# Zakat module

A self-contained Zakat tracker built on the same local-only store as the rest
of the app. There is no account, network call or backend: every record lives in
the `zakat` section of `LocalData` and is included in backup/restore.

## Scope

- Track zakatable assets: cash, gold, silver, investments, business inventory,
  receivables and personal-use property that is explicitly excluded.
- Track liabilities with a configurable deduction policy.
- Resolve Nisab from a chosen gold or silver standard and per-gram prices.
- Track the Hawl with a fixed Hijri date, a dynamic Nisab-reached date, or a
  manual schedule.
- Confirm immutable annual cycles, record partial, advance and correcting
  payments, and keep an audit trail.
- Show lifetime history of cycles and payments.

Zakat (the obligatory due) and Sadaqah (voluntary giving) are separate. Only
Zakat payments are recorded here; the UI says so wherever recipients appear.

## Storage

`src/types/zakat.ts` defines the domain. The whole feature is one row in the
`zakat` collection (`ZakatState`) so a confirmed cycle, its payments and the
audit log are written in one SQLite transaction. `src/services/local/db.ts`
normalizes that row on load; `src/utils/backup.ts` validates and round-trips it.

Money is an integer number of minor units. The Zakat rate is stored as
`rateBasisPoints` (250 = 2.5%) and applied as
`Math.round(net * basisPoints / 10_000)`.

## Cycle immutability

A confirmed `ZakatCycle` stores the full snapshot: per-asset and per-liability
lines, the calculation breakdown, the policy, the metal prices, the Nisab and
the policy version. Editing an asset, a liability, a price or the policy later
never rewrites that snapshot.

Corrections are explicit: `correctZakatCycle` archives the original, moves its
payments to the replacement cycle, and creates a new cycle with `correctionOf`.
Archived cycles reject new payments. The history totals ignore superseded
cycles so a correction is not counted twice.

Payments are independent records linked by `cycleId`. Cycle totals are derived
from the payment records (`cycleWithPayments`), so deleting a payment
recalculates the balance instead of editing a cached number. Overpayment needs
`{ allowOverpayment: true }`; the default path rejects it.

## Calculation order (`features/zakat/calculations`)

1. Value each asset. Gold uses pure grams (`grams × karat / 24`) and the 24k
   price; silver uses grams × purity and the fine-silver price. If no metal
   price exists, the recorded value is used with a warning. Non-metal assets use
   the recorded value (foreign currency is converted when the asset is saved).
2. Decide inclusion: personal-use property and assets marked not zakatable are
   out; long-term investments and doubtful/bad receivables follow the policy.
3. Sum eligible wealth.
4. Apply the liability policy (`due_now`, `all`, `none`), capped at eligible
   wealth.
5. Compare net wealth with the Nisab (`nisabGoldGrams`/`nisabSilverGrams` × the
   current per-gram price). No price means no due amount.
6. Apply 2.5% only when Nisab is reached.

Every step is a pure function with integer outputs and is covered by
`calculations/__tests__/engine.test.ts`.

## Scheduling

`resolveSchedule(profile, today)` returns the Hawl start and expected due date.

- **Fixed Hijri date** (`fixedHijriMonth`, `fixedHijriDay`): the next occurrence
  on or after today; the Hawl start is one lunar year earlier.
- **Dynamic**: the Hawl starts on `hawlStartDate` (or `nisabReachedDate`) and is
  due one lunar year later. Wealth dropping back below Nisab is surfaced as a
  warning; it never silently resets the Hawl.
- **Manual**: the user supplies the start and/or expected due date.

All three modes are reachable from the settings screen: dynamic writes
`hawlStartDate` and confirmation derives the due date one lunar year later,
fixed writes `fixedHijriMonth`/`fixedHijriDay`, and manual writes
`manualDueDate`. Saving the first asset or debt still starts the Hawl at today's
date when no start date exists yet.

The calendar is the tabular Islamic calendar, implemented in
`calculations/calendar.ts`. It is deterministic and needs no ICU data, but an
observed or Umm al-Qura calendar can differ by one day. Fixed mode is therefore
a tracking preference, not a fatwa. The UI states this.

## Screens

The module is a four-screen flow under `src/app/(tabs)/zakat/`, reached from the
drawer, the Home card and Settings:

| Route | Purpose |
| --- | --- |
| `index` | Total zakatable wealth, Nisab and amount due; warnings; one-tap add asset/debt; the saved assets and debts; a link to the settings screen; a footer action that confirms the cycle or records a payment |
| `entry-form` | One form for both wealth and debt, with a Wealth/Debt selector. `?id=` edits an existing record and derives its kind; `?kind=liability` opens a new debt |
| `history` | Lifetime totals, expandable cycle cards with the frozen snapshot, payments, correction, and the payment sheet opened by `?pay=<cycleId>` |
| `settings` | Every stored Zakat setting in one screen, opened from the dashboard header or its settings card, and from Settings |

The settings screen edits what the profile stores, and nothing else:

- **Scheduling:** the mode (`dynamic`, `fixed`, `manual`) with the date that
  mode needs — the Hawl start, the fixed Hijri month and day, or the manual due
  date. Only the chosen mode's date is written, so switching modes never clears
  a date the owner may come back to.
- **Prices:** the gold (24K) and silver per-gram prices in the profile currency,
  with the day they were last saved.
- **Nisab:** the standard (silver or gold) and both gram thresholds. The 2.5%
  rate (`rateBasisPoints`) is not a field; the screen shows it and the
  repository keeps it fixed.
- **Methodology:** the liability deduction (`none`, `due_now`, `all`), and
  whether long-term investments and doubtful receivables are included, plus the
  Hawl continuity policy.

`features/zakat/settings.ts` holds the draft and the update, so the screen only
collects text and choices: `draftFromProfile` reads the stored values,
`profileUpdateFromDraft` validates and returns one `updateZakatProfile` call,
and `zakatSettingsSignature` keys the form so a save remounts it from the
stored profile instead of syncing state in an effect. No default is defined
there; every value comes from the profile or from the field.

Two things stay out of the screen: the rate, and the eight
`ZakatReminderSettings` flags. The flags are stored and validated for backup
compatibility, but nothing builds a dashboard event list from them any more, so
they have no visible effect and are not offered as switches. Confirmed cycles
are unaffected by any change here — they keep their own snapshot, and the screen
says so.

Payments are recorded in a bottom sheet on the history screen; over-payment asks
for confirmation and a payment dated before the due date is flagged as an
advance.

### Where wealth comes from

Cash, bank balances and gold are entered once, on the Savings screen, and the
Zakat module copies them into holdings (`features/zakat/savings.ts`,
`syncZakatAssetsFromSavings` in the repository):

- The first visit imports the existing Savings records when Zakat has no
  holdings yet, so the dashboard starts from the same numbers.
- Later changes are pulled only by the **Sync** action in the assets card, and
  the confirmation dialog spells out that linked holdings will be overwritten.
  Savings is never written to; the copy is one-way.
- Each copy keeps `savingsId` and `savingsUpdatedAt`, so a sync upserts by link
  rather than by name. Holdings added by hand have no `savingsId` and are left
  untouched.
- Deleting a linked holding records the id in `profile.ignoredSavingsIds`, so
  the next sync does not resurrect it. The Savings record itself stays.
- Gold is valued from the 24K gram price. When the profile has no price yet, a
  sync seeds it from the Savings valuation instead of leaving gold at zero.

### Choosing a date

Every date in the app — the Hawl start, a liability due date, a payment date,
a due date and a shopping date — uses the shared `DatePicker`
(`src/components/common/DatePicker.tsx`). It looks like a text input but opens
a bottom sheet with a Gregorian month grid on tap, so nobody has to type
`YYYY-MM-DD`:

- Month arrows page through the calendar; adjacent months' days stay visible
  and selecting one follows it into its month.
- Today is ringed; the highlighted day is filled.
- **Today** and **Clear** are shortcuts, and the sheet works on a draft that is
  only written through **Done**, so cancelling leaves the stored value alone.

The stored value is always a local `YYYY-MM-DD` day, and a restored malformed
day simply shows as empty. Dates are picked on the Gregorian calendar only; the
Hijri calendar is still used internally for Hawl scheduling and fixed-date
resolution (`features/zakat/calculations/calendar.ts`), but it is no longer a
date-entry mode.


Feature-local English/Arabic strings live in `features/zakat/localization.ts`
and are read through `useZakatStrings()`, mirroring the app-wide language
switch. Arabic layout follows the existing RTL pipeline.

## Defaults

- Silver Nisab, 595 g; gold Nisab, 85 g.
- Deduct liabilities currently due (`due_now`).
- Exclude long-term investments and doubtful receivables.
- Hawl continuity checked at both start and end (`start_and_end`).
- No hardcoded gold or silver price; prices start at 0 and must be set.

The Zakat currency follows the app currency until the first asset, liability,
cycle or payment is saved. After that, changing the app currency would relabel
stored amounts, so the app currency picker is locked while money records exist.

## Limitations and remaining work

- The tabular Hijri calendar can be ±1 day from local observation. Schedule
  resolution and the Hawl due date use that conversion; dates are entered on a
  Gregorian grid.
- Syncing from Savings overwrites the values of linked holdings; edits made to
  a linked copy in Zakat are replaced by the Savings record on the next sync.
  Manual holdings are unaffected.
- Liabilities are recorded in the Zakat profile currency; only assets carry a
  per-record currency and exchange rate.
- The eight per-reminder flags in `ZakatReminderSettings` are stored for backup
  compatibility only: no screen reads them and the settings screen does not
  expose them. They are not part of the calculation.
- Archived (superseded) cycles stay in history but reject new payments and the
  correction action; there is no explicit archive button in the UI.
- Payments carry an optional `receiptUri`, but there is no attachment picker.
- Zakat records are included in JSON backup/restore, but there is no dedicated
  Zakat CSV/PDF report and the CSV export does not include them.
- Rulings shown in the UI are configurable tracking options, not a substitute
  for a qualified scholar.

## Tests

`npx jest src/features/zakat` covers the pure engine, calendar conversions,
Nisab, inclusion/deduction policies, payment arithmetic, schedule modes and the
repository rules: snapshot immutability, duplicate cycles, partial and
overpayment, archived-cycle rejection, corrections and currency inheritance.
The full suite (`npm test`) and `npx expo lint` pass.

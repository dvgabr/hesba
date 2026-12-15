# Operations: problem reports and over-the-air updates

Both features are **off or manual until they are configured**. Nothing in the app
talks to a server by default.

## 1. Problem reports (the owner sends them)

There is no crash reporter and no backend. When something fails, the app keeps
the error locally and gives the owner a way to send it themselves:

- **The error screen** (`ErrorFallback`, shown by `ErrorBoundary`) offers
  **Preview the report**, **Send the problem**, **Send on WhatsApp** and
  **Send by email** next to **Try again**.
- **Settings → Diagnostics** lists the recorded errors and has the same buttons;
  they send the newest entry together with up to three recent ones.

### What the report contains

`src/services/errorReport.ts` builds the report from an allowlist instead of
copying the log entry:

- the app version and build number,
- the device model and OS version,
- when the error happened,
- the **kind** of failure: Storage, Network, Screen, Input or Unknown,
- **where** it happened, and only when the context is a source path or a
  component name; free text is dropped,
- the error message **after scrubbing**, and up to three recent errors the same way.

Scrubbing (`scrubText`) replaces emails, links, quoted values, any number of two
digits or more, and every Arabic run, each with a placeholder: `<email>`,
`<url>`, `<number>`, `<text>`. Latin words survive only when they are technical:
dotted or underscored identifiers, ALL-CAPS tokens, or words from a fixed error
vocabulary. Everything else becomes `<text>`. A recorded message such as

    فشل حفظ الفاتورة لـ أحمد جبر بمبلغ 12,500.00 على الكارت 4111 1111 1111 1111

leaves as `<text>`, and a stack line leaves as its component name only.

The report is built once per render, so **Preview the report** shows exactly the
text the three send buttons use. Nothing leaves the device until the owner picks
one of them.

`src/services/__tests__/errorReport.test.ts` is the regression guard: it feeds
messages holding a name, an amount, a card number, a phone and an email, and
fails if any of them reaches the report.

### Where the report goes

One file: `src/constants/support.ts`.

```
SUPPORT_WHATSAPP = '201120223494'         # the wa.me chat the button opens
SUPPORT_EMAIL    = 'ahmdgabrr@gmail.com'  # the mail button's address
```

Both are the contacts the owner gave for reports. Change them there and nowhere
else; an empty `SUPPORT_EMAIL` hides the mail button.

## 2. Over-the-air updates (expo-updates)

`expo-updates` is installed and `runtimeVersion` follows `appVersion`, but the
update server URL is not committed. `app.config.js` enables the updater only when
`EXPO_UPDATES_URL` is set:

- **No URL** → `updates.enabled: false`, the app never checks anything.
- **With a URL** → the app checks that server on launch and applies a downloaded
  update on the next start.

An update only applies to a binary with the same runtime version, so a JS fix
reaches 1.0.0 devices without a store review, and a native change still needs a
new build.

### Option A: EAS Update (the supported path, needs an Expo account)

```
npx eas-cli@latest login
npx eas-cli@latest init                     # writes the projectId
npx eas-cli@latest update:configure         # adds updates.url + channel
npx eas-cli@latest build --profile production
npx eas-cli@latest update --branch production
```

### Option B: a self-hosted update server (no EAS account)

`expo-updates` speaks a documented protocol, but you have to run the server:

1. Run a server that speaks the `expo-updates` protocol: a manifest endpoint
   plus the JS bundle and the assets it references. The reference
   implementation lives in the Expo repo.
2. Publish a bundle to it:
   ```
   npx expo export --platform android
   ```
   Upload the exported `dist/` output and register it as the latest update for
   the runtime version and channel.
3. Point the app at it:
   ```
   EXPO_UPDATES_URL=https://updates.example.com/
   ```
4. Rebuild, because the URL is baked into the native config at prebuild time.

A self-hosted server is a small web service with its own HTTPS certificate,
storage and rollback story. EAS Update is the version with none of that to run,
which is why it is listed first.

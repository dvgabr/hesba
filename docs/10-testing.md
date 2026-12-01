# Testing plan

Verification levels:

1. **Pure unit tests (Jest):** money, price aggregation, chart geometry, date
   ranges, search normalization, validation, forms, purchase policy,
   idempotency and CSV generation.
2. **Local repository tests:** AsyncStorage is mocked in memory; tests verify
   persistence and that retrying a purchase creates exactly one purchase.
3. **Static verification:** `npx tsc --noEmit` and `npx expo lint` must pass.
4. **Bundle verification:** `npx expo export --platform web` catches route and
   import errors.
5. **Real-device checks (still outstanding):** create/edit data, force-stop and
   reopen the app, confirm records survive, export CSV and confirm the share
   sheet opens with a readable file.

Current recorded result: 14 suites / 41 tests passing, plus typecheck, lint and
web export passing. Real-device CSV sharing and restart persistence are not yet
recorded as passing.

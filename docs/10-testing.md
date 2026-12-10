# Testing plan

Verification levels:

1. **Pure unit tests (Jest):** money, price aggregation, chart geometry, date
   ranges, search normalization, validation, forms, purchase policy,
   idempotency, CSV generation, quick-add parsing plus product matching and
   spoken-number conversion for voice input.
2. **Local repository tests:** AsyncStorage is mocked in memory; tests verify
   persistence, quick-add writes (items, purchases and catalog reuse) and that
   retrying a purchase creates exactly one purchase.
3. **Static verification:** `npx tsc --noEmit` and `npx expo lint` must pass.
4. **Bundle verification:** `npx expo export --platform web` catches route and
   import errors.
5. **Real-device checks (still outstanding):** create/edit data, force-stop and
   reopen the app, confirm records survive, export CSV and confirm the share
   sheet opens with a readable file.
6. **Voice input:** unit tests cover transcript-to-parser conversion, the
   permission-state mapping (granted / requestable denial / permanent block, plus
   browser states) and the guard that rejects a speech package resolved without a
   usable native module. The native recognizer (`expo-speech-recognition`) is not
   part of Expo Go, so voice must be checked in a development build (`npx expo
   run:android` / `eas build --profile development`). If a generated `android/`
   or `ios/` folder already exists, run `npx expo prebuild --clean` once so the
   config plugin adds the microphone and speech permissions. On device, verify
   the first-tap prompt, a denial that can still be requested, a permanent block
   (the panel must offer **Open settings**) and recovery after enabling the
   permission. Browser support uses the Web Speech API; the blocked-browser
   message was verified with `navigator.permissions` stubbed to `denied`.
7. **Home screen widget:** `buildHomeWidgetProps` is unit tested for currency
   formatting, hidden amounts and disabled sections. The native widget itself
   (`expo-widgets`) only exists in a development or production build: add it from
   the device widget gallery, then check that changing spending, savings, Zakat,
   the currency, the language and both Settings switches refreshes it, and that
   `hideAmounts` masks every figure. Remove the `android/` and `ios/` folders and
   run `npx expo prebuild --clean` once so the widget target and app group are
   generated.
8. **Dashboard section switches:** preference tests cover the defaults, the
   independent toggles and hydration of an older saved state; backup tests cover
   the round trip and the visible-by-default fallback for backups written before
   `homeShowTrend` / `homeShowCategory` / `homeShowDues` existed. The three
   sections themselves are plain conditionals in `home.tsx`.

Current recorded result: 59 suites / 427 tests passing, plus typecheck and lint
passing. Real-device CSV sharing, restart persistence, native voice recognition
and the native widget are not yet recorded as passing.

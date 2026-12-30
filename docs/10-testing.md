# Testing plan

Verification levels:

1. **Pure unit tests (Jest):** money, price aggregation, chart geometry, date
   ranges, search normalization, validation, forms, purchase policy,
   idempotency, CSV generation, quick-add parsing, purchased-last item ordering
   inside category groups, plus product matching and spoken-number conversion
   for voice input.
2. **Local repository tests:** `jest.sqlite-shim.js` stands in for `expo-sqlite`; tests verify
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
7. **Dashboard section switches:** preference tests cover the defaults, the
   independent toggles and hydration of an older saved state; backup tests cover
   the round trip and the visible-by-default fallback for backups written before
   `homeShowSavings` / `homeShowZakat` / `homeShowTrend` / `homeShowCategory` /
   `homeShowDues` existed. The five sections themselves are plain conditionals
   in `home.tsx`.
8. **Pictures:** pure helpers (file naming from a mime type or uri,
   missing values, reading the pictures off a product), the repository rules (a
   picture is still on the note after a restart, the per-note limit, removing one
   picture, keeping the pictures when only the note text changes, deleting them
   with the product, refusing to delete a product that has history) and the
   exports (a backup round trip keeps the references, the CSV lists the files).
   The product's single picture is covered as well: it survives a restart, a
   replacement reports the previous file, and it is deleted with the product. A
   list item's gallery survives a restart, stays off the catalogue product, and
   goes with the item or with the whole list. Picking, the
   camera permission and the file copy need a device: after installing
   `expo-image-picker` the app needs a new development build, like voice input. In
   that build add a picture from a list item, force-stop, reopen and confirm it is
   still on the note, then delete the item and confirm the file is gone.

Current recorded result with the picture work: 77 suites / 520 tests
passing, `npx tsc --noEmit` and `npx expo lint` clean, and
`npx expo export --platform web` builds. Real-device CSV sharing, restart
persistence, native voice recognition and picture picking are not yet recorded as
passing.

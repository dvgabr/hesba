# Operations: problem reports and over-the-air updates

Both features are **off or manual until they are configured**. Nothing in the app
talks to a server by default.

## 1. Problem reports (the owner sends them)

There is no crash reporter and no backend. When something fails, the app keeps
the error locally and gives the owner a way to send it themselves:

- **The error screen** (`ErrorFallback`, shown by `ErrorBoundary`) offers
  **Send the problem** and **Send on WhatsApp** next to **Try again**.
- **Settings → Diagnostics** lists the recorded errors and has the same two
  buttons, which send the newest entry together with up to three recent ones.

The report is built by `src/services/errorReport.ts` and contains only:

- the app version and build number,
- the device model and OS version,
- when the error happened,
- the error message and where it was caught.

No amount, name, list, product, payment or database row is included: the text is
built from the log entry alone. Nothing leaves the device until the owner picks
**Send the problem** (system share sheet: WhatsApp, mail or anything else) or
**Send on WhatsApp** (opens a chat with the support number and the report
prefilled).

### Where the report goes

One file: `src/constants/support.ts`.

```
SUPPORT_WHATSAPP = '+201027952165'   # the wa.me chat the button opens
SUPPORT_EMAIL    = ''                # hidden while empty; fill it to add mail
```

`SUPPORT_EMAIL` is deliberately empty: the mail button only appears once an
address is confirmed for publication.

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

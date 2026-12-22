# Store readiness (Faz 5)

Last updated: 2026-12-22 · Policy: **ADR 019 (consumption-only native; web-only signup + checkout)**

## Package IDs (single source of truth)

| Platform | ID |
|----------|-----|
| Capacitor `appId` | `org.kaifyai.app` |
| iOS bundle | `org.kaifyai.app` |
| Android `applicationId` | `org.kaifyai.app` |
| Play Store URL | `https://play.google.com/store/apps/details?id=org.kaifyai.app` |
| App Store URL | `NEXT_PUBLIC_APP_STORE_URL` or `https://apps.apple.com/app/kaify` |

Canonical package ID is **`org.kaifyai.app`** (matches Google Play Console and App Store Connect). Do **not** use `org.kaify.app`.

## Before a store build

```bash
npm run cap:sync:prod
```

Places `google-services.json` at `android/app/google-services.json` (gitignored). Template: `android/app/google-services.json.example`.

```bash
# Optional release gate
node scripts/ops/verify-google-services.mjs
npm run cap:verify-store
```

`cap:verify-store` asserts live AASA Team ID, Play App Signing SHA-256, package
`org.kaifyai.app`, privacy manifest fields, and the `kaify` URL scheme.

## Native account and billing flow

1. The installed app opens at `/login` (sign-in only).
2. Existing paying members sign in with email OTP or password.
3. Users without an active paid entitlement are rejected and stay on login (plain text: create account / subscribe on kaifyai.org — no tappable checkout).
4. Native UI contains no signup, pricing, purchase, upgrade, or external-payment button.
5. Account creation and Creem checkout exist only on the public website.
6. Successful website checkout may offer `kaify://login` to return to the installed app.

This is a members-only consumption app. Kaify Ai is not submitted as an Apple
reader app, and no reader-app external-link entitlement is claimed.

## Permissions

| Capability | Approach |
|------------|----------|
| Microphone / speech | Declared; Capacitor speech plugin |
| Camera / photos | Info.plist usage strings; UI uses OS Photo Picker / `<input type="file">`. **No `READ_MEDIA_IMAGES`.** Permissions-Policy `camera=(self)`: the live form check uses `getUserMedia`; its video is analysed on the device, never stored or sent. |
| Push | `POST_NOTIFICATIONS` + `PushToggle` consent + runtime request. Android goes through FCM, iPhone directly to Apple (see below). |
| HealthKit | Shipped: daily steps, read only, with background delivery (`HealthBackgroundSync.swift`). Declare it in App Privacy and the review notes. |

## iPhone: one-time setup by the account owner

The code is ready; these three steps need the Apple and Codemagic accounts.

1. Apple Developer → Identifiers → `org.kaifyai.app`: switch on **Push Notifications** and **Associated Domains**. Recreate the App Store profile and upload it to Codemagic as `kaify_app_store_healthkit` (the build stops with a clear message until then).
2. Apple Developer → Keys → create an **APNs** key. In Railway set `APNS_KEY_ID`, `APNS_TEAM_ID` (`APZ7L5F5UZ`) and `APNS_PRIVATE_KEY` (the text of the `.p8` file).
3. Install the TestFlight build, switch notifications on in Settings and check that one arrives.

Crashes of the iPhone app are read by `CrashReporter.swift` (Apple MetricKit) on the next launch and
appear in Sentry with the tag `platform: ios`. Android uses the Sentry SDK (`SENTRY_DSN_ANDROID` in Codemagic).

## Store privacy declarations

The iOS privacy manifest and App Store Connect / Play Data Safety forms must
describe the same data practices:

- account identifiers and email
- health and fitness data entered by the user
- photos/videos submitted for analysis
- device ID used for push delivery
- purchase history / subscription entitlement
- crash and performance diagnostics

Generate the Xcode archive privacy report before every submission and compare
it to the store forms.

## Deep links

| File | Purpose |
|------|---------|
| `public/.well-known/apple-app-site-association` | Universal Links — `APZ7L5F5UZ.org.kaifyai.app` |
| `public/.well-known/assetlinks.json` | Android App Links — Play **App Signing** SHA-256 for `org.kaifyai.app` |
| In-app | `/privacy`, `/terms`, `/terms&conditions` → rewrite |

Association files must use the live Team ID and Play App Signing certificate fingerprint.
Do **not** put the Play upload-key SHA-256 into production `assetlinks.json`.

## Screenshots

See [evidence/store-screenshots-checklist.md](./evidence/store-screenshots-checklist.md).

## TestFlight / Play internal

Operator evidence (install + sign-in) is recorded in [evidence/faz5-store-checklist.md](./evidence/faz5-store-checklist.md).

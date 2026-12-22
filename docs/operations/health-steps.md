# Step sync: Apple Health and Health Connect

Owner's picks, 2026-12-22: 1 (all fixes), 2a + 2b + 2c (foreground, Android
background, iOS background), 3a (highest value per day across sources),
4a (the phone's local day), 5a (plain step counts), 6a (same flow for
under-18s, steps never shown in shares), 7 (store texts), 8 (tests).

## How it works

| Step | iOS | Android |
| --- | --- | --- |
| Permission | Apple Health sheet from the Connect tap only (`@capgo/capacitor-health`) | One Health Connect sheet for steps, history and background reads (`KaifyHealthSync.requestStepPermissions`) |
| Read | One `HKStatisticsCollectionQuery` day per local calendar day; Apple de-duplicates iPhone + Watch | One `aggregate(StepsRecord.COUNT_TOTAL)` per local calendar day; Health Connect de-duplicates by the user's source priority |
| Open app | Launch, return to foreground, every 15 minutes (`CapacitorShell`) | Same |
| Closed app | `HKObserverQuery` + hourly background delivery (`ios/App/App/HealthBackgroundSync.swift`) | `StepSyncWorker`, hourly WorkManager job (`android/app/.../health/`) |
| Upload | `POST /api/health/steps` (session) or `POST /api/health/steps/background` (device token) | Same |

- Days are cut at the phone's local midnight; a DST day is 23 or 25 hours.
  Each row stores the phone's time zone (`health_steps.time_zone`).
- Raw samples are used only for a day whose statistics read failed, and then
  only the largest single source counts, so an iPhone and a Watch never add up.
- The server keeps one row per day per source and shows the **highest** value
  per day (`lib/health/step-merge.ts`). `google_fit` is the label of Android
  rows saved before Health Connect got its own (`health_connect`).
- Background sync uses a device token (`khs_…`, 256 random bits). Only its
  SHA-256 is stored (`health_sync_tokens`, service role only). It can upload
  step counts for one user and nothing else, goes only to
  `https://kaifyai.org`, and is revoked on Disconnect, on a new connect from
  the same platform, and when health consent is withdrawn. iOS keeps it in the
  Keychain (after first unlock, this device only); Android in app-private
  storage (`allowBackup` is off).
- Builds without the native `KaifyHealthSync` plugin (store builds before this
  change) still sync in the open app; only background sync needs the new build.

## Store texts

### App Store Connect

- **App Privacy → Health & Fitness → Fitness (steps):** collected, linked to
  the user, used for App Functionality only, not used for tracking.
- **Review notes:** "Kaify Ai reads the step count from Apple Health (read
  only, nothing is written) after the user taps Connect in Settings → Step
  sync. Steps are shown in the user's own activity chart and given to their
  in-app coaches. HealthKit data is never used for advertising, never sold and
  never shared with third parties for their own use. Background delivery keeps
  the chart current when the app is closed. To test: Settings → Step sync →
  Connect, allow Steps, then open Analytics."
- **Signing:** the entitlements now include
  `com.apple.developer.healthkit.background-delivery`. If the Codemagic build
  says the provisioning profile lacks it, regenerate the
  `kaify_app_store_healthkit` profile in the Apple Developer portal (HealthKit
  is already on for the App ID) and upload it to Codemagic.

### Google Play Console

- **App content → Health apps / Health Connect permissions declaration:**
  - `READ_STEPS`: "Shows the user's daily steps in their activity chart and
    lets their in-app coaches adjust cardio and calorie advice."
  - `READ_HEALTH_DATA_HISTORY`: "Reads the last 7 days on first connect so the
    weekly chart is complete; Kaify never reads further back."
  - `READ_HEALTH_DATA_IN_BACKGROUND`: "Updates the step chart about once an
    hour while the app is closed, so coaches and reminders use today's steps."
  - Video: Settings → Step sync → Connect → Health Connect sheet → Analytics.
- **Data safety:** Health and fitness → Fitness info: collected, not shared,
  processed for App functionality, encrypted in transit, user can delete
  (account deletion and Disconnect).
- **Removed:** `ACTIVITY_RECOGNITION` (steps come only from Health Connect).

### Privacy policy (owner's decision)

Apple (guideline 5.1.3) and Google's Health Connect policy ask the privacy
policy to name the health source and its limits. Suggested paragraph, not yet
added to `lib/legal/documents/privacy.ts` (changing it changes the policy
text users agreed to):

> **Apple Health and Health Connect.** If you connect them, Kaify Ai reads
> only your daily step count, including in the background. We use it to show
> your activity and to personalise your coaches. We never write to these
> services, never use this data for advertising, never sell it, and never
> share it with third parties for their own purposes. Disconnecting stops the
> reads; deleting your account deletes the stored counts.

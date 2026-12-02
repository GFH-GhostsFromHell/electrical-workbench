# Call Evidence Logger — Android source prototype (0.1)

A private, standalone incident journal for calls received on the user's own Android phone. No network permission, no analytics, no caller lookup, no audio recording, no tracking, no automatic accusations. Records use app-private storage with AES-GCM and an Android Keystore key. Backup disabled; uninstall/reset/key loss can erase access, so export relevant entries regularly. Exported files are plaintext. Do not post reports publicly.

## Build and install
Requires JDK 17, Android SDK platform 35, Android Studio (or Gradle 8.9), and internet access to download the official Android Gradle plugin. Open this directory in Android Studio, sync Gradle, then Build > Build APK(s) or run on a test phone. No Gradle wrapper binary is included. With a local Gradle 8.9 installation: `gradle :app:assembleDebug`. The unsigned-by-user debug APK is at `app/build/outputs/apk/debug/app-debug.apk` (signed with local debug key). This source package is **not a tested or built APK**. Review/test before relying on it for evidence.

## Use
1. Open the app. Add a manual incident, or choose Enable automatic capture and approve Android's caller ID/spam role. This replaces the current screening app; this prototype allows every call and does not provide spam blocking. You can pause capture and restore your original caller ID/spam app in Android Settings.
2. Capture eligible incoming telephone screening events. Android does not pass private/restricted/unknown/payphone presentations to this service; contact-listed calls are generally excluded because the app does not request contacts permission. VoIP app calls, pre-install calls, blocked calls, and certain OEM/carrier call types may not be visible. No duration/answered status available. A manual record is clearly labeled. Caller display name is optional and may be unavailable. Android 11+ exposes the carrier verification result when available. Passed does not mean a caller is trustworthy; failed/not verified does not establish malicious intent.
3. Review an entry, record exact words separately from context and mark it for inclusion. Annotation history retains edits. Exact displayed number repeats are not a match of real people.
4. Export only selected records via Android's system file picker. Text is human-readable; JSON retains structured fields plus a SHA-256 checksum of compact report JSON, not a signature or independent chain-of-custody guarantee. The device clock is not independently trusted. Export again if the system kills the app during file selection. Preserve existing call log screenshots and voicemails separately. No data is sent automatically.
5. Call your carrier about malicious call trace availability and ask police what evidence they need. Some Canadian providers offer *57; verify your plan supports it before dialing. Do not call back an unknown caller to investigate. In immediate danger call 911.

## QA required
- Clean Android Studio build, manifest merge and APK installation on Android 10, 11, 15 and the actual target Samsung phone.
- Role grant/revoke, pause, previous spam app restoration, non-contact incoming call, outgoing ignored, withheld number manual entry, missed calls, dual-SIM, carrier verification unknown/pass/fail, reboot, process termination, locked screen, OEM behavior.
- Annotation editing/history, report selection, file-picker cancellation, export interruption, repeated numbers, local encryption/key loss, quota (5000 entries), corruption failure, deletion, backup/uninstall behavior.
- Accessibility, system insets, long lists/performance, memory/storage and battery impact. The screening callback responds before logging; automatic persistence is best-effort, not guaranteed.
- Production hardening: pagination and efficient indexed encrypted records, export verification utility, user-controlled retention, independent security review and signed release.

Official documentation: https://developer.android.com/reference/android/telecom/CallScreeningService ; https://developer.android.com/develop/connectivity/telecom/dialer-app/prevent-spoofing ; https://crtc.gc.ca/eng/phone/telemarketing/identit.htm

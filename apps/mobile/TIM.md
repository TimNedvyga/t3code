# Tim's build

The iOS app under Tim's own identity: name `T3`, bundle `com.respiregames.t3code`, team `A2LS3PGF58`.
One switch, `T3CODE_TIM_BUILD=1` (env or the repository-root `.env.local`), applies `tim.config.ts`:

- Off: T3 Connect relay and Clerk (no keys set), Apple sign-in, Expo OTA updates, the t3.codes
  associated domains, upstream's widgets and their Live Activity (relay-fed).
- On: the share extension `com.respiregames.t3code.sharing` with App Group `group.com.respiregames.t3code`,
  and T3Pad's native layer (below).

## Native layer

T3Pad's alerts, Live Activity and widgets, fed by T3Pad's push watcher (`door/push.py`) instead of the
relay. Design: `~/claude-memory/docs/t3pad/specs/2026-12-07-t3-mobile-stage2-design.md`.

- `plugins/withTimNative.cjs` adds two extension targets, `T3Notify` (`com.respiregames.t3code.notify`,
  notification service) and `T3Widgets` (`com.respiregames.t3code.widgets`, widgets and Live Activity),
  iOS 26, both in the App Group. Their sources stay in `tim-native/<Target>/` (with each target's
  `Info.plist` and entitlements) and are referenced from the Xcode project: a Swift edit needs no
  prebuild, a new file does (`fingerprint.config.js` hashes the file list, so `ship-mobile.sh` runs it).
- The app gets `aps-environment` (always `development`: device builds, Release included, are signed for
  development, so their tokens are sandbox), communication notifications, the Live Activity keys and the
  `remote-notification` background mode.

The app pairs directly with a T3 server by host and pairing token; the server's TLS certificate must be
trusted by the device (no custom trust in the app). Enter the address with `https://`: a bare IP means
`http`. A TLS proxy in front of T3 must send `X-Forwarded-Proto: https`, or the app's DPoP proofs do not
match the URL the server sees and pairing fails with "The environment credential is invalid".

## Added over upstream

- Dictation clean-up, as in the web client: Settings → Voice → Cleanup (per device, off by default, asks
  once). Each take, from on-device or server transcription, goes to the draft's environment's
  `/api/voice/post-process` (needs `orchestration:operate`); a failure keeps the raw text and alerts.
- The Mac's client settings, one way: at launch and on each return to the foreground the app fetches
  them from T3Pad's door (`extra.macSettingsUrl` in `tim.config.ts`, `https://192.168.1.84:3775/`,
  per-device keys left out), 3 s timeout; no answer keeps the last copy (`mac-client-settings.json` in
  the app's documents). Settings → Voice → Cleanup says when they last synced. Dictation takes the
  Mac's language, translation, personal dictionary, filler-word and silence filtering, clean-up prompt
  and correction cue, plus the environment's project dictionary and the project's name, as the web
  client does. Each sync overwrites the mobile preferences that mean the same: language, follow-up
  behavior, tool call visibility, math rendering, working shelf, project grouping. Nothing goes back.
  The clean-up consent stays per device: the desktop keeps it outside `client-settings.json`.
- Prompt suggestions, as in the web client: a chip above the thread composer while it is empty and
  the thread idle; a tap or a hardware Tab puts the text in the composer without sending. Follows the
  server's Labs setting `promptSuggestionsEnabled` (no mobile toggle). Suggestions live only in the
  server's memory, so threads whose last turn ended before the server started have none.
- Lucide project icons, as in the web client: the glyph bare in the project's color (web's 600 / 400
  shades by appearance; the rasterized thread-link chips use the -500 shade, one image for both),
  drawn from `lucide`'s icon data with `react-native-svg`. An unknown name falls back to the monogram.

## Build

From `apps/mobile`. Release builds embed the JS bundle, so no Metro.

```sh
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 # CocoaPods fails without a UTF-8 locale
T3CODE_TIM_BUILD=1 EXPO_NO_GIT_STATUS=1 CI=1 npx expo prebuild --clean --platform ios
cd ios

# Simulator: build/dd-sim/Build/Products/Release-iphonesimulator/T3.app
xcodebuild -workspace T3.xcworkspace -scheme T3 -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath build/dd-sim build

# Device: build/dd-device/Build/Products/Release-iphoneos/T3.app
xcodebuild -workspace T3.xcworkspace -scheme T3 -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath build/dd-device \
  -allowProvisioningUpdates build
```

## Gotchas

- `expo prebuild` regenerates `ios/` even without `--clean`, Pods included: always run it with the
  locale above so its `pod install` succeeds.
- Expo sets the signing team before expo-sharing adds its target; `tim.config.ts` sets it again after.
- New App IDs or profiles fail with "No Accounts" while the Mac's screen is locked, `caffeinate` or not.

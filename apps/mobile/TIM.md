# Tim's build

The iOS app under Tim's own identity: name `T3`, bundle `com.respiregames.t3code`, team `A2LS3PGF58`.
One switch, `T3CODE_TIM_BUILD=1` (env or the repository-root `.env.local`), applies `tim.config.ts`:

- Off: T3 Connect relay and Clerk (no keys set), Apple sign-in, Expo OTA updates, the t3.codes
  associated domains, upstream's widgets and their Live Activity (relay-fed).
- On: the share extension `com.respiregames.t3code.sharing` with App Group `group.com.respiregames.t3code`,
  and T3Pad's native layer (below).

## Native layer

T3Pad's alerts, Live Activity and widgets, fed by T3Pad's push watcher (`door/push.py`) instead of the
relay, and its intents, quick actions and Pencil squeeze. Design: `~/claude-memory/docs/t3pad/specs/2026-12-07-t3-mobile-stage2-design.md`.

- `plugins/withTimNative.cjs` adds two extension targets, `T3Notify` (`com.respiregames.t3code.notify`,
  notification service) and `T3Widgets` (`com.respiregames.t3code.widgets`, widgets and Live Activity),
  iOS 26, neither in the App Group (nothing they keep is shared: the widgets cache in their own defaults, as
  T3Pad's). Their sources stay in `tim-native/<Target>/` (with each target's
  `Info.plist` and entitlements) and are referenced from the Xcode project: a Swift edit needs no
  prebuild, a new file does (`fingerprint.config.js` hashes the file list when `T3CODE_TIM_BUILD=1` is in the
  environment, so `ship-mobile.sh` runs it).
- The app gets `aps-environment` (always `development`: device builds, Release included, are signed for
  development, so their tokens are sandbox), communication notifications, the Live Activity keys and the
  `remote-notification` background mode.
- `modules/t3-tim-native` (local Expo module, iOS; autolinked into every build, upstream's too, by choice: it
  acts only when Info.plist `T3TimBuild` is true, and a conditional link would need its own config) is
  T3Pad's `Push.swift` and `Watcher.swift`: at launch it asks for notification permission and registers
  the device token with the watcher (`https://192.168.1.84:3776/register`, `app` =
  `com.respiregames.t3code`); a background push sets the badge, and a `clear` removes the thread's alerts,
  completes, then answers `/got` (the watcher's calls time out at 5 s: away from home they would outlast the
  background time); on each return to the foreground the watcher's `/state` decides which alerts stay and
  the badge, and the app posts `/here` every minute (`/away` when it leaves). `ios/Shared/` (`Door.swift`,
  `Watcher.swift`, `ThreadsActivity.swift`) is compiled into T3Widgets too. expo-notifications stays the notification center's
  delegate: a tap opens the alert's `body.deepLink` through upstream's handler, and a banner shows in
  the foreground unless that thread is on screen. `src/features/tim/threadNotifications.ts` tells the
  module which thread is on screen (one line in `App.tsx`): its alerts go at once and on each return.
- `T3Notify` is T3Pad's `T3PadNotify` (copied): it makes an alert a communication notification with the
  project's lucide icon in its color, drawn from `tim-native/Lucide/` (`lucide.ttf` from `lucide-static`
  0.552.0, as T3Pad's; replace it in both repositories when T3 brings an icon the font lacks).
- `T3Widgets` is T3Pad's `T3PadWidgets`: one Live Activity for all threads (`ThreadsLive.swift`: Lock Screen,
  Dynamic Island, the watch's Smart Stack and CarPlay) and the widgets "T3 Counts", "T3 Threads" and "T3 Board"
  (`ThreadsWidgets.swift`), which read the watcher's `/state` and `/board`. The app registers the push-to-start
  token and each activity's update token (`start`, `activity`), the extension its widget token (`widgets`); the
  watcher starts, updates and ends the activity and reloads the widgets, and the app reloads them on each return
  to the foreground. A tap opens `t3code://threads/<env>/<thread>` (`Door.link`, each id encoded as the alerts'
  `deepLink`). Upstream's relay-fed Live Activity (`AgentActivity`) stays inert.
- T3Pad's App Intents "New Thread" and "Dictate" (Action Button, Siri, Spotlight, Shortcuts; `tim-native/T3App/`,
  which withTimNative compiles into the app target: the system reads App Intents from the app's own metadata) and
  the same two as quick actions on the icon (set by the module; upstream's quick actions are Android-only). The
  intents, the quick actions and an Apple Pencil Pro squeeze (`UIPencilInteraction` on each scene's main window,
  only the active one acts) post an ask to the module (`Asks`), which keeps it until JS takes it, as one can come
  before JS runs. `src/features/tim/dictation.ts` (`installTimAsks`, one line in `App.tsx`): "new" opens New task;
  "dictate" and the squeeze call `requestDictation()`, as T3Pad: the composer on screen toggles its take (start,
  or stop and transcribe); with none (a cold start too), New task opens and the take starts in the composer of
  the draft the project picker opens, through `/new?dictate=1` (`takeDictateLink` in `getAppStateFromPath`).
  Only a link `requestDictation()` opened itself starts a take: `t3code://new?dictate=1` from outside just
  opens New task. `useDictationRequest` (one line in `ThreadComposer`) registers the focused composer; only a
  draft's composer takes a pending take, which is dropped once navigation leaves the new task's screens.
- The Board's key: `T3PadKey = $(T3PAD_KEY)` in `tim-native/T3Widgets/Info.plist`, taken from the environment at
  xcodebuild time (T3Pad's `ship-mobile.sh` exports it from `~/.config/t3pad/board.key`), never committed. Built
  without it, the Board says "Can't reach T3".
- Copied from T3Pad `c157127`: `Shared/ThreadsActivity.swift`, `T3PadNotify/NotificationService.swift` and
  `Lucide/` verbatim, `T3PadWidgets/ThreadsLive.swift` and `ThreadsWidgets.swift` with only the thread URLs changed.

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
- Full-screen media turns on an iPhone: upstream keeps the iPhone in portrait
  (`T3WorkspaceOrientationSubscriber`, app delegate mask); with `T3TimBuild` it allows landscape while
  the image viewer (thread images, Mermaid diagrams) or Quick Look (other files) is presented
  (`modules/t3-native-controls/ios/T3TimMediaOrientation.swift`). The app lays out in landscape under
  the viewer, so the offsets of its scroll views are saved on opening and put back once it is portrait
  again (only after a turn): without that, a thread lost its place by up to a screen. iPad unchanged.

## Build

From `apps/mobile`. Release builds embed the JS bundle, so no Metro.

```sh
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8 # CocoaPods fails without a UTF-8 locale
export T3CODE_TIM_BUILD=1 # xcodebuild too: its bundle phase embeds the JS config (`extra.timBuild`)
EXPO_NO_GIT_STATUS=1 CI=1 npx expo prebuild --clean --platform ios
cd ios

# Simulator: build/dd-sim/Build/Products/Release-iphonesimulator/T3.app
export T3PAD_KEY=$(cat ~/.config/t3pad/board.key) # the Board's key: never in a file of this repository
xcodebuild -workspace T3.xcworkspace -scheme T3 -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath build/dd-sim build

# Device: build/dd-device/Build/Products/Release-iphoneos/T3.app
xcodebuild -workspace T3.xcworkspace -scheme T3 -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath build/dd-device \
  -allowProvisioningUpdates build
```

## Gotchas

- An xcodebuild without `T3CODE_TIM_BUILD=1` builds the native layer but embeds upstream's JS config: the app
  is named "T3 Code" in `EXConstants.bundle/app.config`, and the JS side of the fork (asks, thread alerts) stays
  off while the native side runs.

- `expo prebuild` regenerates `ios/` even without `--clean`, Pods included: always run it with the
  locale above so its `pod install` succeeds.
- Expo sets the signing team before expo-sharing adds its target; `tim.config.ts` sets it again after.
- New App IDs or profiles fail with "No Accounts" while the Mac's screen is locked, `caffeinate` or not.
- Simulator: `xcrun simctl push` shows the watcher's alerts (build them with `notification()` in T3Pad's
  `door/push.py`) and a tap opens the thread, but the alert keeps the app's icon (T3Pad's too: no
  communication look there), and a `content-available` push never reaches the app ("only supported
  on-device"), so `clear` is checked on a device. A simulator gets a real APNs token and registers it
  with the live watcher: remove its `devices.json` entries afterwards (T3Pad `docs/agents/push.md`).
- T3Pad and T3 on one device share the vendor id (development builds): the watcher keys tokens by
  (app, device). Each app with a start token gets its own Live Activity: with both installed the Lock
  Screen shows two cards of the same threads and the Dynamic Island two minimal bubbles.
- Simulator: unlike background pushes, the watcher's push-to-start does reach a simulator (sandbox): the
  activity shows with "Allow Live Activities from T3?", and once allowed the app reports its update token
  and updates arrive. Widget pushes to `com.respiregames.t3code.push-type.widgets` are accepted (200).

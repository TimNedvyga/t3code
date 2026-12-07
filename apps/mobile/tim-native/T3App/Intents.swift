import AppIntents
internal import T3TimNative  // as Expo's generated provider imports it

// T3Pad's intents, for the Action Button, Spotlight, Siri and Shortcuts. In the app target: the system reads App
// Intents from the app's own metadata, which a pod's static library does not reach.
struct NewThread: AppIntent {
  static let title: LocalizedStringResource = "New Thread"
  static let openAppWhenRun = true
  // openAppWhenRun's successor from iOS 26, as T3Pad.
  @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

  @MainActor
  func perform() async -> some IntentResult {
    Asks.post("new")
    return .result()
  }
}

struct Dictate: AppIntent {
  static let title: LocalizedStringResource = "Dictate"
  static let openAppWhenRun = true
  @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

  @MainActor
  func perform() async -> some IntentResult {
    Asks.post("dictate")
    return .result()
  }
}

struct Shortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(intent: NewThread(), phrases: ["New thread in \(.applicationName)"], shortTitle: "New Thread", systemImageName: "square.and.pencil")
    AppShortcut(intent: Dictate(), phrases: ["Dictate in \(.applicationName)"], shortTitle: "Dictate", systemImageName: "mic")
  }
}

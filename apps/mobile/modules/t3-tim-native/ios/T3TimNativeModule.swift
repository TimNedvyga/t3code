import ExpoModulesCore

public final class T3TimNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("T3TimNative")

    // The thread on screen (nil: none): its alerts go now and on every return to the foreground.
    Function("setThreadOnScreen") { (threadId: String?) in
      Task { @MainActor in
        Push.onScreen = threadId
        if let threadId { await Push.remove(thread: threadId) }
      }
    }
  }
}

import ExpoModulesCore

public final class T3TimNativeModule: Module {
  private var asks: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("T3TimNative")

    // "ask" only says there is something to take: an event sent before JS listens is lost.
    Events("ask")
    OnCreate {
      self.asks = NotificationCenter.default.addObserver(forName: .t3TimAsk, object: nil, queue: .main) { [weak self] _ in
        self?.sendEvent("ask")
      }
    }
    OnDestroy {
      if let asks = self.asks { NotificationCenter.default.removeObserver(asks) }
    }

    AsyncFunction("takeAsks") { () -> [String] in
      MainActor.assumeIsolated { Asks.take() }
    }.runOnQueue(.main)

    // The thread on screen (nil: none): its alerts go now and on every return to the foreground.
    Function("setThreadOnScreen") { (threadId: String?) in
      Task { @MainActor in
        Push.onScreen = threadId
        if let threadId { await Push.remove(thread: threadId) }
      }
    }
  }
}

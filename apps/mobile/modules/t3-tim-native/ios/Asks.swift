import Foundation

// What the intents, the quick actions and the Pencil squeeze ask of the app ("new", "dictate"). Kept until JS takes
// them: at a cold start they come before it runs.
@MainActor
public enum Asks {
  private static var pending: [String] = []

  public static func post(_ what: String) {
    pending.append(what)
    NotificationCenter.default.post(name: .t3TimAsk, object: nil)
  }

  static func take() -> [String] {
    defer { pending = [] }
    return pending
  }
}

extension Notification.Name {
  static let t3TimAsk = Notification.Name("T3TimAsk")
}

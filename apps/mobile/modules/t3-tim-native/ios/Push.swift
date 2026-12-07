import UIKit
import UserNotifications

// T3Pad's Push.swift: the watcher's alerts carry the thread id as their thread identifier.
@MainActor
enum Push {
  static var onScreen: String?  // the thread the app shows: its alerts are read

  static func start(_ application: UIApplication) {
    Task {
      _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound])
      application.registerForRemoteNotifications()  // a token comes even when alerts are refused: background pushes still work
    }
  }

  static func remove(thread: String) async {
    let center = UNUserNotificationCenter.current()
    let ids = await center.deliveredNotifications().filter { $0.request.content.threadIdentifier == thread }.map(\.request.identifier)
    center.removeDeliveredNotifications(withIdentifiers: ids)
  }

  private struct State: Decodable { struct Counts: Decodable { let waiting: Int }; let notified: [String]; let counts: Counts }

  // Background pushes can be late or dropped, and iOS keeps only the last one it holds back: the watcher's list wins.
  static func settle() async {
    guard let (data, _) = try? await URLSession.shared.data(from: Door.push.appending(path: "state")),
          let state = try? JSONDecoder().decode(State.self, from: data) else { return }
    let center = UNUserNotificationCenter.current()
    let gone = await center.deliveredNotifications().filter { !state.notified.contains($0.request.content.threadIdentifier) }
    center.removeDeliveredNotifications(withIdentifiers: gone.map(\.request.identifier))
    try? await center.setBadgeCount(state.counts.waiting)
  }
}

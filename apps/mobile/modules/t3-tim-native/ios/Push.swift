import ActivityKit
import UIKit
import UserNotifications
import WidgetKit

// T3Pad's Push.swift: the watcher's alerts carry the thread id as their thread identifier; it runs the one Live Activity.
@MainActor
enum Push {
  static var onScreen: String?  // the thread the app shows: its alerts are read

  static func start(_ application: UIApplication) {
    Task {
      _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound])
      application.registerForRemoteNotifications()  // a token comes even when alerts are refused: background pushes still work
    }
    live()
  }

  // Awaited in the loops: after a start push the app may have only a moment of background time.
  static func live() {
    Task { for await token in Activity<ThreadsActivity>.pushToStartTokenUpdates { await Watcher.register(token, kind: "start") } }
    Task {
      if Activity<ThreadsActivity>.activities.isEmpty { await Watcher.register(nil, kind: "activity") }  // an app update ended it: the watcher may start a new one
      for activity in Activity<ThreadsActivity>.activities { follow(activity) }
      for await activity in Activity<ThreadsActivity>.activityUpdates { follow(activity) }
    }
  }

  private static func follow(_ activity: Activity<ThreadsActivity>) {
    Task { for await token in activity.pushTokenUpdates { await Watcher.register(token, kind: "activity") } }
  }

  static func remove(thread: String) async {
    let center = UNUserNotificationCenter.current()
    let ids = await center.deliveredNotifications().filter { $0.request.content.threadIdentifier == thread }.map(\.request.identifier)
    center.removeDeliveredNotifications(withIdentifiers: ids)
  }

  private struct State: Decodable { struct Counts: Decodable { let waiting: Int }; let notified: [String]; let counts: Counts }

  // On every return to the foreground.
  static func sync() async {
    WidgetCenter.shared.reloadAllTimelines()  // asked in the foreground: not counted in the widgets' budget
    await settle()
  }

  // Background pushes can be late or dropped, and iOS keeps only the last one it holds back: the watcher's list wins.
  static func settle() async {
    var request = URLRequest(url: Door.push.appending(path: "state"))
    request.timeoutInterval = 5  // as Watcher's
    guard let (data, _) = try? await URLSession.shared.data(for: request),
          let state = try? JSONDecoder().decode(State.self, from: data) else { return }
    let center = UNUserNotificationCenter.current()
    let gone = await center.deliveredNotifications().filter { !state.notified.contains($0.request.content.threadIdentifier) }
    center.removeDeliveredNotifications(withIdentifiers: gone.map(\.request.identifier))
    try? await center.setBadgeCount(state.counts.waiting)
  }
}

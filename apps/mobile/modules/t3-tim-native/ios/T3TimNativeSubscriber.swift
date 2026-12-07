import ExpoModulesCore
import UIKit
import UserNotifications

// Tim's build only (Info.plist T3TimBuild): alerts, clears, the badge and the Live Activity from T3Pad's push watcher.
// expo-notifications stays the notification center's delegate, so taps and foreground banners are upstream's.
public final class T3TimNativeSubscriber: ExpoAppDelegateSubscriber {
  private static let on = Bundle.main.object(forInfoDictionaryKey: "T3TimBuild") as? Bool == true
  private var here: Task<Void, Never>?

  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    guard Self.on else { return true }
    Push.start(application)
    // T3Pad's quick actions; expo-quick-actions misses one that cold-starts a scene app before JS listens.
    application.shortcutItems = [("new", "New Thread", "square.and.pencil"), ("dictate", "Dictate", "mic")].map {
      UIApplicationShortcutItem(type: $0, localizedTitle: $1, localizedSubtitle: nil, icon: UIApplicationShortcutIcon(systemImageName: $2))
    }
    return true
  }

  public func application(
    _ application: UIApplication, performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    guard Self.on, ["new", "dictate"].contains(shortcutItem.type) else { return completionHandler(false) }
    Asks.post(shortcutItem.type)
    completionHandler(true)
  }

  public func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    guard Self.on else { return }
    Task { await Watcher.register(deviceToken, kind: "alert") }
  }

  public func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    if Self.on { NSLog("apns %@", "\(error)") }
  }

  // Completed once the alerts are gone: the watcher's calls after it are best effort, away from home they would
  // outlast the background time.
  public func application(
    _ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
    fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
  ) {
    guard Self.on else { return completionHandler(.noData) }
    let badge = (userInfo["aps"] as? [String: Any])?["badge"] as? Int, thread = userInfo["clear"] as? String
    Task { @MainActor in
      // iOS does not apply a background push's badge by itself.
      if let badge { try? await UNUserNotificationCenter.current().setBadgeCount(badge) }
      if let thread { await Push.remove(thread: thread) }
      completionHandler(.newData)
      if let thread { await Watcher.got(thread) }
      await Push.settle()
    }
  }

  public func applicationDidBecomeActive(_ application: UIApplication) {
    guard Self.on else { return }
    Squeeze.attach()
    Task { @MainActor in
      await Push.sync()
      if let thread = Push.onScreen { await Push.remove(thread: thread) }
    }
    here?.cancel()
    here = Task { @MainActor in
      repeat { await Watcher.here(true) } while (try? await Task.sleep(for: .seconds(60))) != nil
    }
  }

  public func applicationWillResignActive(_ application: UIApplication) {
    guard Self.on else { return }
    here?.cancel()
    Task { await Watcher.here(false) }
  }
}

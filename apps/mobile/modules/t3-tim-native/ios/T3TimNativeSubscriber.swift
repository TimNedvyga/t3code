import ExpoModulesCore
import UIKit
import UserNotifications

// Tim's build only (Info.plist T3TimBuild): alerts, clears, the badge and the Live Activity from T3Pad's push watcher.
// expo-notifications stays the notification center's delegate, so taps and foreground banners are upstream's.
public final class T3TimNativeSubscriber: ExpoAppDelegateSubscriber {
  private static let on = Bundle.main.object(forInfoDictionaryKey: "T3TimBuild") as? Bool == true
  private var here: Task<Void, Never>?

  public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    if Self.on { Push.start(application) }
    return true
  }

  public func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
    guard Self.on else { return }
    Task { await Watcher.register(deviceToken, kind: "alert") }
  }

  public func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
    if Self.on { NSLog("apns %@", "\(error)") }
  }

  // Completed only after the work: the app may be suspended again as soon as it is.
  public func application(
    _ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
    fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void
  ) {
    guard Self.on else { return completionHandler(.noData) }
    let badge = (userInfo["aps"] as? [String: Any])?["badge"] as? Int, thread = userInfo["clear"] as? String
    Task { @MainActor in
      // iOS does not apply a background push's badge by itself.
      if let badge { try? await UNUserNotificationCenter.current().setBadgeCount(badge) }
      if let thread { await Push.remove(thread: thread); await Watcher.got(thread) }
      await Push.settle()
      completionHandler(.newData)
    }
  }

  public func applicationDidBecomeActive(_ application: UIApplication) {
    guard Self.on else { return }
    Task { @MainActor in
      await Push.settle()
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

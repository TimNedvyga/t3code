import UIKit

// The push watcher (T3Pad's door/push.py). Every build of this app is signed for development, so its tokens are sandbox ones.
enum Watcher {
  // Kinds: alert (this app's notifications), start (push-to-start the activity), activity (updates to the running one; nil: none runs), widgets (their reloads).
  @MainActor static func register(_ token: Data?, kind: String) async {
    let hex = token?.map { String(format: "%02x", $0) }.joined()
    NSLog("apns %@ token %@", kind, hex ?? "none")
    await post("register", ["kind": kind, "token": hex, "env": "sandbox"])
  }

  // A clear push reached this device: the watcher's log is the only place to see that.
  @MainActor static func got(_ thread: String) async {
    await post("got", ["thread": thread])
  }

  // The app is in front (said again every minute) or left: the watcher holds alerts back while Tim is at a client.
  @MainActor static func here(_ on: Bool) async {
    await post(on ? "here" : "away", [:])
  }

  @MainActor private static func post(_ path: String, _ body: [String: String?]) async {
    var request = URLRequest(url: Door.push.appending(path: path))
    request.httpMethod = "POST"
    request.timeoutInterval = 5  // not the default 60 s: away from home the address does not answer
    let device = UIDevice.current.identifierForVendor?.uuidString
    request.httpBody = try? JSONEncoder().encode(body.merging(["device": device, "app": Door.app]) { own, _ in own })
    _ = try? await URLSession.shared.data(for: request)  // the watcher may be down
  }
}

import Foundation

// T3Pad's door on the Mac (the same address as T3Pad's Shared/Addresses.swift).
enum Door {
  static let push = URL(string: "https://192.168.1.84:3776")!  // the push watcher: /register, /got, /here, /away, /state
  static let app = "com.respiregames.t3code"  // the watcher's id for this app: in an extension Bundle.main is the extension's
  static let open = URL(string: "t3code://")!  // opens the app where it was

  // The watcher's thread path (/<env>/<thread>) as the app's thread link, each id encoded as push.py's deepLink: ids can hold %3A.
  static func link(_ path: String) -> URL? {
    let plain = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
    let ids = path.split(separator: "/").compactMap { $0.addingPercentEncoding(withAllowedCharacters: plain) }
    return URL(string: "t3code://threads/" + ids.joined(separator: "/"))
  }
}

import Foundation

// T3Pad's door on the Mac (the same address as T3Pad's Shared/Addresses.swift).
enum Door {
  static let push = URL(string: "https://192.168.1.84:3776")!  // the push watcher: /register, /got, /here, /away, /state
  static let app = "com.respiregames.t3code"  // the watcher's id for this app: in an extension Bundle.main is the extension's
}

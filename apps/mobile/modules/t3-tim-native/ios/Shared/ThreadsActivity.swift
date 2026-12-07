import ActivityKit

// The watcher (door/push.py) sends the content state; plain keys, default JSON decoding.
struct ThreadsActivity: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        struct Thread: Codable, Hashable, Identifiable {
            let id: String, title: String, status: String, path: String
            var icon: String?, color: String?  // the project's lucide icon, its color in hex
            var started: Double?  // the activity only: epoch s
            var text: String?  // the activity and the board: what the thread waits for ; the board: what it does or has done
            var project: String?, at: Double?  // the board only: epoch s of the start or the end
        }
        let working: Int
        let waiting: Int
        let path: String?
        let threads: [Thread]
    }
}

import SwiftUI
import WidgetKit

struct ThreadsEntry: TimelineEntry {
    var date = Date.now
    let state: ThreadsActivity.ContentState?
    let read: Date?  // when that state came from the watcher

    static let sample = ThreadsEntry(state: .init(working: 2, waiting: 1, path: nil, threads: [
        .init(id: "a", title: "Fix the door certificate renewal", status: "approval", path: "/", icon: "terminal", color: "4b5563"),
        .init(id: "b", title: "Perf sweep, pass 2", status: "working", path: "/", icon: "tree-palm", color: "ea580c"),
        .init(id: "c", title: "Live Activity for T3Pad", status: "working", path: "/", icon: "gallery-thumbnails", color: "9333ea"),
    ]), read: .now)

    static let board = ThreadsEntry(state: .init(working: 2, waiting: 1, path: nil, threads: [
        .init(id: "a", title: "Fix the door certificate renewal", status: "approval", path: "/", icon: "terminal", color: "4b5563", text: "Restart the door to load the new certificate?", project: "rig"),
        .init(id: "b", title: "Perf sweep, pass 2", status: "working", path: "/", icon: "tree-palm", color: "ea580c", text: "The first pass is done. Measuring the shadows again.", project: "sand", at: Date.now.timeIntervalSince1970 - 1500),
        .init(id: "c", title: "Live Activity for T3Pad", status: "background", path: "/", icon: "gallery-thumbnails", color: "9333ea", text: "Build for the iPad", project: "T3Pad"),
        .init(id: "d", title: "Lamp shade, second fit", status: "ready", path: "/", icon: "printer", color: "16a34a", text: "The new ring fits with a gap of 0.2 mm.", project: "3Dprinting", at: Date.now.timeIntervalSince1970 - 4000),
    ]), read: .now)

    // The watcher's answer (/state or /board), else the last one read: off the home network the shown time tells its age.
    static func fetch(_ page: String) async -> ThreadsEntry {
        struct Answer: Decodable { let live: ThreadsActivity.ContentState }
        let store = UserDefaults.standard
        var request = URLRequest(url: Door.push.appending(path: page), timeoutInterval: 10)
        if page == "board" { request.setValue(Bundle.main.object(forInfoDictionaryKey: "T3PadKey") as? String, forHTTPHeaderField: "X-T3Pad-Key") }
        if let (data, _) = try? await URLSession.shared.data(for: request),
           let raw = try? JSONEncoder().encode(JSONDecoder().decode(Answer.self, from: data).live) {
            store.set(raw, forKey: page)
            store.set(Date.now, forKey: page + "Read")
        }
        return ThreadsEntry(state: store.data(forKey: page).flatMap { try? JSONDecoder().decode(ThreadsActivity.ContentState.self, from: $0) },
                            read: store.object(forKey: page + "Read") as? Date)
    }
}

struct ThreadsProvider: TimelineProvider {
    var board = false
    private var sample: ThreadsEntry { board ? .board : .sample }
    private var page: String { board ? "board" : "state" }

    func placeholder(in context: Context) -> ThreadsEntry { sample }
    func getSnapshot(in context: Context, completion: @escaping @Sendable (ThreadsEntry) -> Void) {
        let preview = context.isPreview  // Context is not Sendable
        Task { completion(preview ? sample : await .fetch(page)) }
    }
    func getTimeline(in context: Context, completion: @escaping @Sendable (Timeline<ThreadsEntry>) -> Void) {
        Task { completion(Timeline(entries: [await .fetch(page)], policy: .after(.now + 15 * 60))) }
    }
}

// The watcher pushes a reload when the threads change; iOS budgets them.
struct WidgetPush: WidgetPushHandler {
    func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) { Task { await Watcher.register(pushInfo.token, kind: "widgets") } }
}

struct CountsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "T3PadCounts", provider: ThreadsProvider()) { Counts(entry: $0) }
            .configurationDisplayName("T3 Counts")
            .description("Threads that wait for you and threads at work.")
            .supportedFamilies([.systemSmall])
            .pushHandler(WidgetPush.self)
    }
}

struct ThreadsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "T3PadThreads", provider: ThreadsProvider()) { ThreadList(entry: $0) }
            .configurationDisplayName("T3 Threads")
            .description("The threads that wait for you, then those at work.")
            .supportedFamilies([.systemMedium])
            .pushHandler(WidgetPush.self)
    }
}

struct BoardWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "T3PadBoard", provider: ThreadsProvider(board: true)) { Board(entry: $0) }
            .configurationDisplayName("T3 Board")
            .description("What each thread waits for, does or has done.")
            .supportedFamilies(families)
            .pushHandler(WidgetPush.self)
    }

    private var families: [WidgetFamily] {  // iPad: wide on the Home Screen, tall only in Today View
        if #available(iOS 27, *) { [.systemExtraLarge, .systemExtraLargePortrait] } else { [.systemExtraLarge] }
    }
}

private struct Header: View {
    let read: Date?
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text("T3")
            Spacer()
            if let read { Text(read, format: .dateTime.hour().minute()) } else { Text("offline") }
        }
        .font(.caption.weight(.semibold)).foregroundStyle(.secondary)
    }
}

private struct Counts: View {
    let entry: ThreadsEntry
    var body: some View {
        VStack(alignment: .leading) {
            Header(read: entry.read)
            Spacer(minLength: 0)
            HStack(alignment: .top, spacing: 18) {
                Count(n: entry.state?.waiting, label: "waiting", color: .orange).widgetAccentable((entry.state?.waiting ?? 0) > 0)
                Count(n: entry.state?.working, label: "working", color: .blue)
            }
        }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .containerBackground(.fill.tertiary, for: .widget)
        .widgetURL(entry.state?.url)
    }
}

private struct Count: View {
    let n: Int?, label: String, color: Color
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(n.map(String.init) ?? "–").font(.system(size: 44, weight: .bold))
                .foregroundStyle(n ?? 0 == 0 ? AnyShapeStyle(.secondary) : AnyShapeStyle(color))
            Text(label).font(.caption).foregroundStyle(.secondary)
        }
    }
}

private struct ThreadList: View {
    let entry: ThreadsEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Header(read: entry.read)
            if let state = entry.state {
                Summary(state: state).font(.subheadline.weight(.semibold))  // "All quiet" when there are no rows
                Rows(threads: state.threads)
            } else {
                Text("Can't reach T3").font(.subheadline).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .containerBackground(.fill.tertiary, for: .widget)
        .widgetURL(entry.state?.url)
    }
}

private struct Board: View {
    @Environment(\.widgetFamily) private var family
    let entry: ThreadsEntry
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                if let state = entry.state { Summary(state: state).font(.headline) } else { Text("Can't reach T3").font(.headline) }
                Spacer(minLength: 8)
                if let read = entry.read { Text(read, format: .dateTime.hour().minute()).font(.caption).foregroundStyle(.secondary) }
            }
            if let threads = entry.state?.threads, !threads.isEmpty {
                ViewThatFits(in: .vertical) {  // all the threads with long texts, else shorter texts, else fewer threads
                    ForEach([4, 3], id: \.self) { columns(threads, lines: $0) }
                    ForEach((1...threads.count).reversed(), id: \.self) { columns(Array(threads.prefix($0)), lines: 2) }
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .dynamicTypeSize(...DynamicTypeSize.xLarge)
        .containerBackground(.fill.tertiary, for: .widget)
        .widgetURL(entry.state?.url)
    }

    @ViewBuilder private func columns(_ threads: [ThreadsActivity.ContentState.Thread], lines: Int) -> some View {
        if family == .systemExtraLarge {
            let half = (threads.count + 1) / 2
            HStack(alignment: .top, spacing: 28) {
                BoardColumn(threads: Array(threads.prefix(half)), lines: lines)
                BoardColumn(threads: Array(threads.dropFirst(half)), lines: lines)
            }
        } else {
            BoardColumn(threads: threads, lines: lines)
        }
    }
}

private struct BoardColumn: View {
    let threads: [ThreadsActivity.ContentState.Thread], lines: Int
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(Array(threads.enumerated()), id: \.element.id) { n, thread in
                if n == 0 || section(threads[n - 1]) != section(thread) {
                    Text(section(thread)).font(.caption.weight(.semibold)).foregroundStyle(thread.waits ? AnyShapeStyle(.orange) : thread.tone)
                        .padding(.top, n == 0 ? 0 : 4).widgetAccentable(thread.waits)
                }
                BoardRow(thread: thread, lines: lines)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func section(_ thread: ThreadsActivity.ContentState.Thread) -> String {
        switch thread.status {
        case "working": "Working"
        case "background": "In background"
        case "ready": "Finished"
        default: "Waiting for you"
        }
    }
}

private struct BoardRow: View {
    let thread: ThreadsActivity.ContentState.Thread, lines: Int
    var body: some View {
        Link(destination: thread.url) {
            HStack(alignment: .top, spacing: 10) {
                Tile(icon: thread.icon, color: thread.color, size: 26).padding(.top, 2)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 6) {
                        Text(thread.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                        Spacer(minLength: 0)
                        if let at = thread.at { time(Date(timeIntervalSince1970: at)).font(.caption).foregroundStyle(.secondary).fixedSize() }
                        Image(systemName: thread.symbol).font(.footnote.weight(.semibold)).foregroundStyle(thread.tone)
                    }
                    Text("\(Text(verbatim: thread.project.map { $0 + "  " } ?? "").foregroundStyle(.secondary))\(Text(verbatim: thread.text ?? ""))")
                        .font(.footnote).foregroundStyle(.primary.opacity(0.85)).lineLimit(lines).fixedSize(horizontal: false, vertical: true)
                        .privacySensitive()  // a request can hold a secret: the system may hide it on a locked device
                }
            }
            .widgetAccentable(thread.waits)
            .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
        }
    }

    private func time(_ date: Date) -> Text {
        Text(date, format: Calendar.current.isDateInToday(date) ? .dateTime.hour().minute() : .dateTime.day().month())
    }
}

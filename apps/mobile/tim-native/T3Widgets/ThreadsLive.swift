import ActivityKit
import SwiftUI
import WidgetKit

struct ThreadsLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ThreadsActivity.self) { context in
            Card(state: context.state, stale: context.isStale).opacity(context.isStale ? 0.5 : 1).widgetURL(context.state.url)
        } dynamicIsland: { context in
            let state = context.state
            return DynamicIsland {
                // The counts beside the camera, the rows below: the whole Lock Screen face is taller than the bottom region.
                DynamicIslandExpandedRegion(.leading) { IslandCount.working(state).padding(.leading, 4) }
                DynamicIslandExpandedRegion(.trailing) { IslandCount.waiting(state).padding(.trailing, 4) }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        if state.threads.isEmpty { Text("All quiet").font(.subheadline).foregroundStyle(.secondary) }
                        Rows(threads: Array(state.threads.prefix(3)), timers: !context.isStale)  // the bottom region fits three, with no texts
                    }
                    .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4)
                    .dynamicTypeSize(...DynamicTypeSize.xLarge).opacity(context.isStale ? 0.5 : 1)
                }
            } compactLeading: {
                IslandCount.working(state)
            } compactTrailing: {
                IslandCount.waiting(state)
            } minimal: {
                Text("\(state.waiting > 0 ? state.waiting : state.working)")
                    .foregroundStyle(state.waiting > 0 ? AnyShapeStyle(.orange) : state.working > 0 ? AnyShapeStyle(.blue) : AnyShapeStyle(.secondary))
            }
            .widgetURL(state.url)
        }
        .supplementalActivityFamilies([.small])  // else the watch builds its card from the island's two counts
    }
}

private struct Card: View {
    @Environment(\.activityFamily) private var family
    let state: ThreadsActivity.ContentState, stale: Bool
    var body: some View {
        if family == .small { Wrist(state: state, stale: stale) } else { Face(state: state, stale: stale).padding(.horizontal).padding(.vertical, 12) }
    }
}

// The watch's Smart Stack card (CarPlay too), some 190 x 83 pt: the counts, then what the first waiting thread asks, else two threads.
private struct Wrist: View {
    let state: ThreadsActivity.ContentState, stale: Bool
    var body: some View {
        let asks = state.threads.first.map { $0.waits && $0.text != nil } ?? false
        let threads = Array(state.threads.prefix(asks ? 1 : 2))
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 10) {
                if state.waiting > 0 { count(state.waiting, waitingSymbol).foregroundStyle(.orange) }
                if state.working > 0 { count(state.working, workingSymbol).foregroundStyle(.blue) }
                if state.working + state.waiting == 0 { Text("All quiet") }
                Spacer(minLength: 4)
                Text("T3").foregroundStyle(.secondary)
            }
            .font(.footnote.weight(.semibold))
            ForEach(threads) { row($0, alone: threads.count == 1) }
        }
        .padding(.horizontal, 4).padding(.vertical, 4).dynamicTypeSize(...DynamicTypeSize.large)
    }

    private func count(_ n: Int, _ symbol: String) -> some View {
        HStack(spacing: 4) { Image(systemName: symbol).imageScale(.small); Text("\(n)") }
    }

    // Narrower than the phone's row: the title gets the width, a working thread shows only its timer.
    private func row(_ thread: ThreadsActivity.ContentState.Thread, alone: Bool) -> some View {
        Link(destination: thread.url) {
            HStack(alignment: .top, spacing: 7) {
                Tile(icon: thread.icon, color: thread.color, size: 18)
                VStack(alignment: .leading, spacing: 1) {
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text(thread.title).font(.subheadline).fontWeight(thread.waits ? .semibold : .regular)
                            .foregroundStyle(thread.status == "background" ? .secondary : .primary)
                            .lineLimit(alone && thread.text == nil ? 2 : 1)
                        Spacer(minLength: 0)
                        Group {
                            if thread.status == "working", !stale, let start = thread.started.map(Date.init(timeIntervalSince1970:)) {
                                Text(verbatim: Date.now.timeIntervalSince(start) < 2400 ? "00:00" : "0:00:00").hidden()  // as in Rows
                                    .overlay(alignment: .trailing) { Text(start, style: .timer).multilineTextAlignment(.trailing) }
                                    .monospacedDigit().fixedSize()
                            } else {
                                Image(systemName: thread.symbol)
                            }
                        }
                        .font(.caption).foregroundStyle(thread.tone)
                    }
                    if let text = thread.text { Text(text).font(.caption).foregroundStyle(.secondary).lineLimit(2) }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
        }
    }
}

// The two counts' look, in the activity and the widgets.
let workingSymbol = "ellipsis.bubble.fill", waitingSymbol = "hand.raised.fill"

extension ThreadsActivity.ContentState {
    var url: URL? { path.flatMap(Door.link) }
}

extension ThreadsActivity.ContentState.Thread {
    var url: URL { Door.link(path) ?? Door.open }
    var waits: Bool { !["working", "background", "ready"].contains(status) }
    var symbol: String {
        switch status {
        case "working": workingSymbol
        case "background": "hourglass"
        case "approval": waitingSymbol
        case "request": "person.fill.questionmark"
        case "limited": "gauge.with.dots.needle.100percent"
        case "failed": "exclamationmark.triangle.fill"
        case "ready": "checkmark.circle.fill"
        default: "questionmark.bubble.fill"  // input, asks
        }
    }
    var tone: AnyShapeStyle {
        switch status {
        case "working": AnyShapeStyle(.blue)
        case "background": AnyShapeStyle(.secondary)
        case "failed": AnyShapeStyle(.red)
        case "ready": AnyShapeStyle(.green)
        default: AnyShapeStyle(.orange)
        }
    }
}

private struct Face: View {
    let state: ThreadsActivity.ContentState, stale: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {  // four rows, or three with two texts, stay under the card's 160 pt
            HStack {
                Summary(state: state).font(.headline)
                Spacer(minLength: 8)  // the Lock Screen centres content that does not fill the width
                Text("T3").font(.caption.weight(.semibold)).foregroundStyle(.secondary)
            }
            Rows(threads: Array(state.threads.prefix(state.threads.contains { $0.text != nil } ? 3 : 4)), timers: !stale, texts: true)
        }
        .dynamicTypeSize(...DynamicTypeSize.xLarge)  // the Lock Screen card has a fixed height
    }
}

struct Summary: View {
    let state: ThreadsActivity.ContentState
    var body: some View {
        HStack(spacing: 12) {
            if state.working > 0 { part("\(state.working) working", workingSymbol).foregroundStyle(.blue) }
            if state.waiting > 0 { part("\(state.waiting) waiting", waitingSymbol).foregroundStyle(.orange).widgetAccentable() }
            if state.working + state.waiting == 0 { Text("All quiet") }
        }
    }

    private func part(_ text: String, _ symbol: String) -> some View {
        HStack(spacing: 5) { Image(systemName: symbol).imageScale(.small); Text(text) }
    }
}

struct Rows: View {  // the Live Activity's and the medium widget's
    let threads: [ThreadsActivity.ContentState.Thread]
    var timers = false, texts = false
    var body: some View {
        ForEach(threads) { thread in
            // A row opens its own thread; a tap beside the rows goes to widgetURL.
            Link(destination: thread.url) {
                HStack(alignment: .top, spacing: 9) {
                    Tile(icon: thread.icon, color: thread.color)
                    VStack(alignment: .leading, spacing: 1) {
                        HStack(spacing: 8) {
                            Text(thread.title).fontWeight(thread.waits ? .semibold : .regular)
                                .foregroundStyle(thread.status == "background" ? .secondary : .primary)
                            Spacer(minLength: 0)
                            mark(thread).foregroundStyle(thread.tone)
                        }
                        .font(.subheadline)
                        if texts, let text = thread.text { Text(text).font(.caption).foregroundStyle(.secondary) }
                    }
                    .lineLimit(1)
                }
                .widgetAccentable(thread.waits)
                .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
            }
        }
    }

    private func mark(_ thread: ThreadsActivity.ContentState.Thread) -> some View {
        HStack(spacing: 5) {
            if timers, let start = thread.started.map(Date.init(timeIntervalSince1970:)) {
                // A timer text takes all the width it is offered: a hidden one of the same length sets it. The watcher's refresh widens it before the first hour is over.
                Text(verbatim: Date.now.timeIntervalSince(start) < 2400 ? "00:00" : "0:00:00").hidden()
                    .overlay(alignment: .trailing) { Text(start, style: .timer).multilineTextAlignment(.trailing).minimumScaleFactor(0.5) }
            }
            Image(systemName: thread.symbol).imageScale(.small)  // not inside the timer's text: the activity drops it there
        }
        .monospacedDigit().fixedSize()
    }
}

struct Tile: View {  // the project's T3 icon
    @Environment(\.widgetRenderingMode) private var mode
    let icon: String?, color: String?
    var size: CGFloat = 20
    var body: some View {
        let full = mode == .fullColor  // a tinted Home Screen turns every color into one: the glyph would vanish on its square
        let glyph = [icon, "message-square"].lazy.compactMap { $0.flatMap { Lucide.glyph($0, size: size * (full ? 0.65 : 0.9)) } }.first
        RoundedRectangle(cornerRadius: size * 0.275, style: .continuous)
            .fill(full ? Color(cgColor: color.flatMap(Lucide.color) ?? CGColor(gray: 0.4, alpha: 1)) : .clear)
            .overlay { if let glyph { Glyph(path: Path(glyph)).fill(full ? .white : .primary) } }
            .frame(width: size, height: size)
    }
}

private struct Glyph: Shape {
    let path: Path
    func path(in rect: CGRect) -> Path {
        let box = path.boundingRect
        return path.applying(CGAffineTransform(a: 1, b: 0, c: 0, d: -1, tx: rect.midX - box.midX, ty: rect.midY + box.midY))  // a font's y points up
    }
}

@MainActor private enum IslandCount {
    static func working(_ state: ThreadsActivity.ContentState) -> some View {
        count(state.working, workingSymbol).foregroundStyle(state.working > 0 ? AnyShapeStyle(.blue) : AnyShapeStyle(.secondary))
    }
    @ViewBuilder static func waiting(_ state: ThreadsActivity.ContentState) -> some View {
        if state.waiting > 0 { count(state.waiting, waitingSymbol).foregroundStyle(.orange) }
    }
    private static func count(_ n: Int, _ symbol: String) -> some View {
        HStack(spacing: 3) { Image(systemName: symbol); Text("\(n)") }.font(.callout.weight(.semibold))
            .dynamicTypeSize(...DynamicTypeSize.large)  // the island's slots have a fixed height
    }
}

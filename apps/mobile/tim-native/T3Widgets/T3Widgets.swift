import SwiftUI
import WidgetKit

@main
struct T3Widgets: WidgetBundle {
    var body: some Widget {
        PlaceholderWidget()
    }
}

// Placeholder until the widgets are ported from T3Pad.
struct PlaceholderWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Placeholder", provider: Provider()) { _ in
            Text("T3").containerBackground(.fill.tertiary, for: .widget)
        }
        .configurationDisplayName("T3")
        .supportedFamilies([.systemSmall])
    }

    struct Provider: TimelineProvider {
        func placeholder(in context: Context) -> SimpleEntry { SimpleEntry(date: .now) }
        func getSnapshot(in context: Context, completion: @escaping (SimpleEntry) -> Void) { completion(SimpleEntry(date: .now)) }
        func getTimeline(in context: Context, completion: @escaping (Timeline<SimpleEntry>) -> Void) {
            completion(Timeline(entries: [SimpleEntry(date: .now)], policy: .never))
        }
    }

    struct SimpleEntry: TimelineEntry { let date: Date }
}

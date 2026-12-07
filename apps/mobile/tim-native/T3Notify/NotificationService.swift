import Intents
import UIKit
import UserNotifications

// Makes an alert a communication notification: the project's T3 icon is the picture, the app's icon a badge on it.
final class NotificationService: UNNotificationServiceExtension {
    override func didReceive(_ request: UNNotificationRequest, withContentHandler handler: @escaping (UNNotificationContent) -> Void) {
        let content = request.content
        guard let icon = content.userInfo["icon"] as? String, let color = (content.userInfo["color"] as? String).flatMap(Lucide.color),
              let image = Self.draw(icon, on: color) else { return handler(content) }
        let sender = INPerson(personHandle: INPersonHandle(value: content.threadIdentifier, type: .unknown), nameComponents: nil,
                              displayName: content.title, image: INImage(imageData: image), contactIdentifier: nil, customIdentifier: nil)
        let intent = INSendMessageIntent(recipients: nil, outgoingMessageType: .outgoingMessageText, content: content.body, speakableGroupName: nil,
                                         conversationIdentifier: content.threadIdentifier, serviceName: nil, sender: sender, attachments: nil)
        handler((try? content.updating(from: intent)) ?? content)
    }

    private static func draw(_ icon: String, on color: CGColor) -> Data? {
        guard let path = Lucide.glyph(icon, size: 96) else { return nil }
        let frame = CGRect(x: 0, y: 0, width: 180, height: 180), box = path.boundingBoxOfPath
        return UIGraphicsImageRenderer(size: frame.size).pngData {
            let c = $0.cgContext
            c.setFillColor(color)
            c.fill(frame)
            c.translateBy(x: frame.midX, y: frame.midY)
            c.scaleBy(x: 1, y: -1)  // a font's y points up
            c.translateBy(x: -box.midX, y: -box.midY)
            c.addPath(path)
            c.setFillColor(gray: 1, alpha: 1)
            c.fillPath()
        }
    }
}

import UserNotifications

// Placeholder: passes every alert through unchanged.
final class NotificationService: UNNotificationServiceExtension {
    override func didReceive(_ request: UNNotificationRequest, withContentHandler handler: @escaping (UNNotificationContent) -> Void) {
        handler(request.content)
    }
}

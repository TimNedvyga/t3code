import QuickLook
import UIKit

// Tim's build (Info.plist T3TimBuild): on an iPhone, full-screen images (the image viewer, Quick Look)
// turn with the device while the rest of the app stays portrait.
extension T3WorkspaceOrientationSubscriber {
  private static let timBuild = Bundle.main.object(forInfoDictionaryKey: "T3TimBuild") as? Bool == true
  private static var offsets: [(scroll: Weak<UIScrollView>, offset: CGPoint)] = []
  private static var rotated = false
  private static var observer: NSObjectProtocol?

  static func presentsMedia(_ window: UIWindow) -> Bool {
    guard timBuild else { return false }
    var presented = window.rootViewController?.presentedViewController
    while let controller = presented {
      if controller is QLPreviewController
        || (controller as? UINavigationController)?.viewControllers.first is T3ImageViewerController {
        return true
      }
      presented = controller.presentedViewController
    }
    return false
  }

  /// UIKit asks for the window's orientations again only when told: on opening and closing media.
  static func mediaChanged(in window: UIWindow?) {
    guard timBuild, UIDevice.current.userInterfaceIdiom == .phone, let window, let root = window.rootViewController else { return }
    if presentsMedia(window) {
      if observer == nil { remember(root.view) }
    } else {
      restore(in: window)
    }
    root.setNeedsUpdateOfSupportedInterfaceOrientations()
    root.presentedViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
  }

  // A turn lays the app out in landscape underneath and its lists lose their place; put them back once portrait again.
  private static func remember(_ view: UIView) {
    rotated = false
    offsets = scrollViews(in: view).map { (Weak($0), $0.contentOffset) }
    observer = NotificationCenter.default.addObserver(
      forName: UIDevice.orientationDidChangeNotification, object: nil, queue: .main
    ) { _ in if UIDevice.current.orientation.isLandscape { rotated = true } }
  }

  private static func restore(in window: UIWindow) {
    observer.map(NotificationCenter.default.removeObserver)
    observer = nil
    guard rotated else { return offsets = [] }
    let saved = offsets
    offsets = []
    for delay in [0.5, 1.0] {
      DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
        guard window.bounds.height > window.bounds.width else { return }
        for (scroll, offset) in saved {
          guard let scroll = scroll.value, !scroll.isTracking, !scroll.isDecelerating else { continue }
          let maxY = max(0, scroll.contentSize.height + scroll.adjustedContentInset.bottom - scroll.bounds.height)
          scroll.setContentOffset(CGPoint(x: offset.x, y: min(offset.y, maxY)), animated: false)
        }
      }
    }
  }

  private static func scrollViews(in view: UIView) -> [UIScrollView] {
    view.subviews.flatMap { scrollViews(in: $0) } + [view].compactMap { $0 as? UIScrollView }
  }
}

private struct Weak<T: AnyObject> {
  weak var value: T?
  init(_ value: T) { self.value = value }
}

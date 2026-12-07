import UIKit

// T3Pad's Pencil squeeze: dictation in the composer on screen.
@MainActor
final class Squeeze: NSObject, UIPencilInteractionDelegate {
  private static let shared = Squeeze()

  // The scenes' main windows only: each window with an interaction gets the squeeze.
  static func attach() {
    for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
      guard let window = (scene.delegate as? UIWindowSceneDelegate)?.window ?? nil,
            !window.interactions.contains(where: { $0 is UIPencilInteraction }) else { continue }
      window.addInteraction(UIPencilInteraction(delegate: shared))
    }
  }

  func pencilInteraction(_ interaction: UIPencilInteraction, didReceiveSqueeze squeeze: UIPencilInteraction.Squeeze) {
    // Every scene's window gets it: only the active one acts.
    guard squeeze.phase == .ended, let view = interaction.view, view.traitCollection.activeAppearance == .active,
          view.window?.windowScene?.activationState == .foregroundActive else { return }
    Asks.post("dictate")
  }
}

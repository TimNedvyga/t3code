import CoreText
import Foundation

// T3's project icons: lucide.ttf names its glyphs as T3 names the icons.
enum Lucide {
    static func glyph(_ name: String, size: CGFloat) -> CGPath? {  // y points up, as in a font
        guard let url = Bundle.main.url(forResource: "lucide", withExtension: "ttf"),
              let font = (CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor])?.first else { return nil }
        let sized = CTFontCreateWithFontDescriptor(font, size, nil), glyph = CTFontGetGlyphWithName(sized, name as CFString)
        return glyph == 0 ? nil : CTFontCreatePathForGlyph(sized, glyph, nil)
    }

    static func color(_ hex: String) -> CGColor? {
        guard let rgb = Int(hex, radix: 16) else { return nil }
        let part = { (shift: Int) in CGFloat(rgb >> shift & 255) / 255 }
        return CGColor(red: part(16), green: part(8), blue: part(0), alpha: 1)
    }
}

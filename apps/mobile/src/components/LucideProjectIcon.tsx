import type { ProjectIconColor } from "@t3tools/contracts";
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Polyline, Rect } from "react-native-svg";
import { useResolveClassNames } from "uniwind";

import { useAppearancePreferences } from "../features/settings/appearance/AppearancePreferencesProvider";
import { lucideIconNode } from "../lib/lucideIcon";

const SHAPES = {
  path: Path,
  circle: Circle,
  ellipse: Ellipse,
  line: Line,
  polygon: Polygon,
  polyline: Polyline,
  rect: Rect,
};

/** The icon's strokes in Lucide's 24-unit box, inside an `Svg`; `scale` draws it at another size. */
export function LucideIconShapes(props: {
  readonly name: string;
  readonly color: string;
  readonly scale?: number;
}) {
  const node = lucideIconNode(props.name);
  if (!node) return null;
  return (
    <G
      scale={props.scale}
      fill="none"
      stroke={props.color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {node.map(([tag, attrs], index) => {
        const Shape = Object.hasOwn(SHAPES, tag) ? SHAPES[tag as keyof typeof SHAPES] : null;
        return Shape ? (
          // oxlint-disable-next-line react/no-array-index-key -- a Lucide icon's shapes are static
          <Shape key={index} {...attrs} fill={attrs.fill ? props.color : "none"} />
        ) : null;
      })}
    </G>
  );
}

// Web's project icon colors: text-<color>-600, dark:text-<color>-400.
const WEB_COLOR_CLASSES: Record<
  ProjectIconColor,
  { readonly light: string; readonly dark: string }
> = {
  gray: { light: "text-gray-600", dark: "text-gray-400" },
  red: { light: "text-red-600", dark: "text-red-400" },
  orange: { light: "text-orange-600", dark: "text-orange-400" },
  amber: { light: "text-amber-600", dark: "text-amber-400" },
  yellow: { light: "text-yellow-600", dark: "text-yellow-400" },
  lime: { light: "text-lime-600", dark: "text-lime-400" },
  green: { light: "text-green-600", dark: "text-green-400" },
  emerald: { light: "text-emerald-600", dark: "text-emerald-400" },
  teal: { light: "text-teal-600", dark: "text-teal-400" },
  cyan: { light: "text-cyan-600", dark: "text-cyan-400" },
  sky: { light: "text-sky-600", dark: "text-sky-400" },
  blue: { light: "text-blue-600", dark: "text-blue-400" },
  indigo: { light: "text-indigo-600", dark: "text-indigo-400" },
  violet: { light: "text-violet-600", dark: "text-violet-400" },
  purple: { light: "text-purple-600", dark: "text-purple-400" },
  fuchsia: { light: "text-fuchsia-600", dark: "text-fuchsia-400" },
  pink: { light: "text-pink-600", dark: "text-pink-400" },
  rose: { light: "text-rose-600", dark: "text-rose-400" },
};

/** A Lucide project icon drawn bare in its color, as web draws it. */
export function LucideProjectIcon(props: {
  readonly name: string;
  readonly color: ProjectIconColor;
  readonly size: number;
}) {
  const { themeAppearance } = useAppearancePreferences();
  const color = useResolveClassNames(WEB_COLOR_CLASSES[props.color][themeAppearance]).color;
  return (
    <Svg width={props.size} height={props.size} viewBox="0 0 24 24">
      <LucideIconShapes name={props.name} color={String(color)} />
    </Svg>
  );
}

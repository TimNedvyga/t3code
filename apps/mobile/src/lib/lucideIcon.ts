import { icons, type IconNode } from "lucide";

// Same lookup as web's lucideIconByName; `icons` also holds the deprecated aliases older overrides saved.
export function lucideIconNode(name: string): IconNode | undefined {
  const exportName = name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
  return Object.hasOwn(icons, exportName) ? icons[exportName as keyof typeof icons] : undefined;
}

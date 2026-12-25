import { ITEM_BY_REF } from "@/assets/data";

export const NO_PICTURE = "/images/no-picture.svg";

export const CURRENCY_ICON = {
  exalted: "/images/exa.png",
  chaos: "/images/chaos.png",
  div: "/images/divine.png",
};

/** The game's own picture of an item, or `undefined` when the app has none. */
export function findIcon(name: string, unique = false): string | undefined {
  for (const namespace of unique
    ? (["UNIQUE"] as const)
    : (["ITEM", "GEM"] as const)) {
    const icon = ITEM_BY_REF(namespace, name)?.[0]?.icon;
    if (icon && icon !== "%NOT_FOUND%") return icon;
  }
  return undefined;
}

/** The market lists pictures of new uniques before the app's own data does. */
export const uniqueArt = (unique: { name: string; icon?: string }) =>
  unique.icon ?? findIcon(unique.name, true);

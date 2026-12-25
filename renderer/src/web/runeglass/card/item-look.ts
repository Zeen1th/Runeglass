import { ItemRarity, type ParsedItem } from "@/parser";
import { GEM } from "@/parser/meta";
import { findIcon, NO_PICTURE } from "../icons";

const TONE = {
  [ItemRarity.Normal]: "normal",
  [ItemRarity.Magic]: "magic",
  [ItemRarity.Rare]: "rare",
  [ItemRarity.Unique]: "unique",
} as const;

/**
 * How the game itself shows this item: its picture, name and name colour. The picture of an
 * offer stands in for items too new for the app's own data.
 */
export function itemLook(item: ParsedItem, offered?: string) {
  const { info } = item;
  const known =
    info.icon && info.icon !== "%NOT_FOUND%" ? info.icon : undefined;
  return {
    name: info.name,
    icon:
      known ??
      offered ??
      (info.unique && findIcon(info.unique.base)) ??
      NO_PICTURE,
    tone:
      item.category && GEM.has(item.category)
        ? ("gem" as const)
        : item.rarity
          ? TONE[item.rarity]
          : ("currency" as const),
  };
}

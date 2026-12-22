import { ItemRarity, type ParsedItem } from "@/parser";
import { GEM } from "@/parser/meta";
import { findIcon } from "../icons";

const TONE = {
  [ItemRarity.Normal]: "normal",
  [ItemRarity.Magic]: "magic",
  [ItemRarity.Rare]: "rare",
  [ItemRarity.Unique]: "unique",
} as const;

/** How the game itself shows this item: its picture, name and name colour. */
export function itemLook(item: ParsedItem) {
  const { info } = item;
  const known =
    info.icon && info.icon !== "%NOT_FOUND%" ? info.icon : undefined;
  return {
    name: info.name,
    icon:
      known ?? (info.unique && findIcon(info.unique.base)) ?? "/images/404.png",
    tone:
      item.category && GEM.has(item.category)
        ? ("gem" as const)
        : item.rarity
          ? TONE[item.rarity]
          : ("currency" as const),
  };
}

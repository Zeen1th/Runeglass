import type { BaseType } from "./interfaces";

const NO_ICON = "%NOT_FOUND%";
const ART_HOST = "https://repoe-fork.github.io/poe2/Art/2DItems/";

/** Pictures for items that `items.ndjson` has none for. Made by `renderer/tools/item-art.mjs`. */
let art: Record<string, string> = {};

export async function loadItemArt() {
  const response = await fetch(`${import.meta.env.BASE_URL}data/item-art.json`);
  if (response.ok) art = await response.json();
}

export function withArt(item: BaseType): BaseType {
  if (item.icon && item.icon !== NO_ICON) return item;
  const path = art[`${item.namespace}/${item.refName}`];
  return path ? { ...item, icon: `${ART_HOST}${encodeURI(path)}.webp` } : item;
}

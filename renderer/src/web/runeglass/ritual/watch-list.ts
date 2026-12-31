import { ITEM_BY_REF, ITEMS_ITERATOR, type BaseType } from "@/assets/data";
import { withArt } from "@/assets/data/item-art";
import type { MarketSnapshot } from "../types";

export interface WatchedItem {
  namespace: "UNIQUE" | "ITEM";
  /** English name */
  name: string;
}

const omen = (name: string): WatchedItem => ({
  namespace: "ITEM",
  name: `Omen of ${name}`,
});
const unique = (name: string): WatchedItem => ({ namespace: "UNIQUE", name });

export const DEFAULT_WATCHED = [
  unique("Headhunter"),
  unique("Mageblood"),
  omen("Sinistral Erasure"),
];

/**
 * Dear items that rituals can offer according to poe2wiki.net (December 2026): its page says so for
 * each of these omens, and that these uniques drop anywhere.
 */
export const SUGGESTED = [
  unique("Kalandra's Touch"),
  unique("The Wanderer"),
  unique("The Vertex"),
  omen("Chance"),
  omen("Sinistral Annulment"),
  omen("Dextral Annulment"),
  omen("Dextral Erasure"),
  omen("Whittling"),
];

/** Dear items that only come from somewhere else, according to the same pages. */
const ELSEWHERE = new Set([
  "Temporalis",
  "Morior Invictus",
  "The Master's Reach",
  "The Fallen Formation",
  "The Gnashing Sash",
  "Safrin's Resolve",
  "Rite of Passage",
  "Runeseeker's Call",
  "Omen of Light",
  "Omen of the Hunt",
  "Omen of Secret Compartments",
  "Omen of Chaotic Rarity",
]);

export interface Watchable extends WatchedItem {
  /** In the language of the app */
  label: string;
  icon: string;
  /** In inventory cells */
  w: number;
  h: number;
  /** Kind of item, such as Belt or Omen */
  kind: string;
  /** Is known not to be offered by rituals. */
  elsewhere: boolean;
}

export const itemKey = ({ namespace, name }: WatchedItem) =>
  `${namespace}/${name}`;

function toWatchable(record: BaseType): Watchable | undefined {
  const { namespace, refName } = record;
  if (namespace !== "UNIQUE" && namespace !== "ITEM") return undefined;
  const kind =
    namespace === "UNIQUE"
      ? record.unique &&
        ITEM_BY_REF("ITEM", record.unique.base)?.[0]?.craftable?.category
      : record.craftable?.category;
  const { icon, w, h, name } = withArt(record);
  if (!kind || !icon?.startsWith("https://") || !w || !h) return undefined;
  return {
    namespace,
    name: refName,
    label: name,
    icon,
    w,
    h,
    kind,
    elsewhere: ELSEWHERE.has(refName),
  };
}

let items: Watchable[] = [];
let itemsOf: unknown;
/** Every item with a picture that has a place in the inventory, each name once. */
function everything(): Watchable[] {
  // Replaced when the data is loaded, also for another language.
  if (itemsOf !== ITEMS_ITERATOR) {
    itemsOf = ITEMS_ITERATOR;
    const known = new Map<string, Watchable>();
    for (const record of [
      ...ITEMS_ITERATOR('"namespace": "UNIQUE"'),
      ...ITEMS_ITERATOR('"craftable": {'),
    ]) {
      const item = toWatchable(record);
      if (item && !known.has(itemKey(item))) known.set(itemKey(item), item);
    }
    items = [...known.values()];
  }
  return items;
}

export const findWatchable = (item: WatchedItem) =>
  everything().find((other) => itemKey(other) === itemKey(item));

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[\u2019']/g, "")
    .trim();

/** Uniques and omens, which is what rituals offer beside plain gear. */
export function searchWatchable(text: string, limit = 8): Watchable[] {
  const wanted = plain(text);
  if (wanted.length < 2) return [];
  return everything()
    .filter((item) => item.namespace === "UNIQUE" || item.kind === "Omen")
    .map((item) => ({ item, at: plain(item.label).indexOf(wanted) }))
    .filter(({ at }) => at !== -1)
    .sort((a, b) => a.at - b.at || a.item.label.localeCompare(b.item.label))
    .slice(0, limit)
    .map(({ item }) => item);
}

/** Items of the same kind and size: the ones a watched item could be mistaken for. */
export const lookAlikes = (item: Watchable) =>
  everything().filter(
    (other) =>
      other.kind === item.kind &&
      other.w === item.w &&
      other.h === item.h &&
      other.name !== item.name,
  );

/** In divines, or `undefined` when the market has none. */
export function marketValue(
  { namespace, name }: WatchedItem,
  market: MarketSnapshot | null,
): number | undefined {
  if (!market) return undefined;
  if (namespace === "ITEM") {
    return Object.hasOwn(market.prices, name) ? market.prices[name] : undefined;
  }
  const offers = market.uniques.filter((u) => u.name === name && !u.corrupted);
  return offers.length ? Math.min(...offers.map((u) => u.value)) : undefined;
}

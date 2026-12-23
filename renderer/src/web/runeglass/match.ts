import { distance } from "fastest-levenshtein";
import type { Reward } from "./types";

interface Entry {
  name: string;
  key: string;
  digits: string;
}

export interface Catalog {
  items: Entry[];
  gems: Entry[];
}

/** How a panel names a random unique -> which poe.ninja categories it can come from. */
export const UNIQUE_GROUPS: Record<string, RegExp> = {
  "Sword": /Sword/,
  "One Hand Sword": /One Hand Sword/,
  "Two Hand Sword": /Two Hand Sword/,
  "One Hand Mace": /One Hand Mace/,
  "Two Hand Mace": /Two Hand Mace/,
  "Mace": /Mace/,
  "Spear": /Spear/,
  "Quarterstaff": /Quarterstaff/,
  "Staff": /^\[Staff\]$/,
  "Talisman": /Talisman/,
  "Wand": /Wand/,
  "Sceptre": /Sceptre/,
  "Dagger": /Dagger/,
  "Bow": /^\[Bow\]$/,
  "Crossbow": /Crossbow/,
  "Quiver": /Quiver/,
  "Focus": /Focus/,
  "Shield": /Shield|Buckler|Targe/,
  "Buckler": /Buckler/,
  "Body Armour": /Body Armour/,
  "Helmet": /Helmet/,
  "Gloves": /Gloves/,
  "Boots": /Boots/,
  "Belt": /^Belt$/,
  "Ring": /^Ring$/,
  "Amulet": /^Amulet$/,
  "Jewellery": /^(Belt|Ring|Amulet)$/,
  "Jewel": /Jewel\]/,
  "Flask": /Flask/,
  "Charm": /Charm/,
};

/** Rewards too broad to put any number on. */
const BROAD_REWARDS = ["Random Currency", "Verisium Pile"];
const BROAD_UNIQUES = ["Rare Unique Item", "Very Rare Unique Item"];

const toKey = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
const toDigits = (text: string) => (text.match(/\d+/g) ?? []).join(",");
const toEntry = (name: string): Entry => ({
  name,
  key: toKey(name),
  digits: toDigits(name),
});

const uniqueEntries = Object.keys(UNIQUE_GROUPS).map(toEntry);
const broadEntries = BROAD_REWARDS.map(toEntry);
const broadUniqueEntries = BROAD_UNIQUES.map(toEntry);

export function createCatalog(names: {
  items: Iterable<string>;
  gems: Iterable<string>;
}): Catalog {
  return {
    items: Array.from(new Set(names.items), toEntry),
    gems: Array.from(new Set(names.gems), toEntry),
  };
}

/**
 * The one entry `text` can be, or `undefined` when nothing is close or two are about as close.
 * Numbers must be equal: one wrong digit is another item, not a typo.
 */
function closest(
  text: string,
  entries: Entry[],
  tolerance: number,
): Entry | undefined {
  const key = toKey(text);
  const digits = toDigits(text);
  if (key.length < 3) return undefined;

  let best: Entry | undefined;
  let bestDistance = Infinity;
  let nextDistance = Infinity;
  let otherNumberDistance = Infinity;
  for (const entry of entries) {
    if (Math.abs(entry.key.length - key.length) >= nextDistance) continue;
    const d = distance(key, entry.key);
    if (entry.digits !== digits) {
      otherNumberDistance = Math.min(otherNumberDistance, d);
    } else if (d < bestDistance) {
      nextDistance = bestDistance;
      bestDistance = d;
      best = entry;
    } else if (d < nextDistance) {
      nextDistance = d;
    }
  }

  const allowed = Math.max(1, Math.floor(key.length * tolerance));
  if (!best || bestDistance > allowed) return undefined;
  if (bestDistance > 0 && nextDistance - bestDistance < 2) return undefined;
  // "Level I9" is as close to 19 as to 9, so the number itself was misread.
  return bestDistance < otherNumberDistance ? best : undefined;
}

/** Tries the text as read, then without a stray mark at its end. */
function closestTrimmed(text: string, entries: Entry[], tolerance = 0.15) {
  return (
    closest(text, entries, tolerance) ??
    closest(text.replace(/\s+\S{1,2}$/, ""), entries, tolerance)
  );
}

// "3x", and "lx" / "IOX" as the recogniser often reads "1x" / "10x".
const QUANTITY = /(?:^|\s|[^\w\s])([\dIlO|]{1,3})\s?[xX]\.?\s+/g;

function splitQuantity(text: string): { quantity: number | null; name: string } {
  const last = [...text.matchAll(QUANTITY)].at(-1);
  if (last) {
    const digits = last[1].replace(/[Il|]/g, "1").replace(/O/g, "0");
    const quantity = parseInt(digits, 10);
    return {
      quantity: quantity > 0 ? quantity : null,
      name: text.slice(last.index + last[0].length),
    };
  }
  return { quantity: null, name: text.replace(/^\S?\s?[xX]\s+/, "") };
}

const PREFIXED = /(?:^|\s)(Skill|Supp?o\w{0,3})(?:\s+Level\s+\S+)?\s?:\s*(.+)$/i;
const UNIQUE = /(?:^|\s)(?:(very\s+)?(rare)\s+)?unique\s+(.+)$/i;

export function matchReward(text: string, catalog: Catalog): Reward {
  const unknown: Reward = { kind: "unknown", text };
  const trimmed = text.trim();

  const unique = UNIQUE.exec(trimmed);
  if (unique) {
    if (unique[2]) {
      const broad = closestTrimmed(
        `${unique[1] ?? ""}Rare Unique ${unique[3]}`,
        broadUniqueEntries,
      );
      return broad ? { kind: "unpriced", name: broad.name } : unknown;
    }
    // A short list of very different words, so a rougher reading is still safe.
    const group = closestTrimmed(unique[3], uniqueEntries, 0.3);
    return group ? { kind: "unique", group: group.name } : unknown;
  }

  const gem = PREFIXED.exec(trimmed);
  if (gem) {
    const found = closestTrimmed(gem[2], catalog.gems);
    return found ? { kind: "unpriced", name: found.name } : unknown;
  }

  const { quantity, name } = splitQuantity(trimmed);
  const broad = closestTrimmed(name, broadEntries);
  if (broad) return { kind: "unpriced", name: broad.name };
  const found = closestTrimmed(name, catalog.items);
  return found ? { kind: "item", name: found.name, quantity } : unknown;
}

/** Whether a line has the form only rewards have: "3x ...", "Unique ...", "Skill: ...". */
export function looksLikeReward(text: string, reward: Reward): boolean {
  if (reward.kind === "unknown") return false;
  return reward.kind !== "item" || reward.quantity !== null || /\bx\b/i.test(text);
}

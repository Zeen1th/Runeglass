import type { MarketSnapshot, UniqueListing } from "./types";

const NINJA = "poe.ninja/poe2/api/economy";
const ART_SERVER = "https://web.poecdn.com/";
const UNIQUE_TYPES = ["UniqueWeapons", "UniqueArmours", "UniqueAccessories"];
const EXCHANGE_TYPES = [
  "Currency",
  "Runes",
  "Expedition",
  "Verisium",
  "UncutGems",
  "Essences",
  "SoulCores",
  "Ritual",
  "Fragments",
  "Abyss",
  "Delirium",
  "Breach",
  "Idols",
  "Forgemarks",
];

/** Fetches `host/path` and returns the parsed JSON, or throws. */
export type GetJson = (url: string) => Promise<unknown>;

type ItemPrices = Pick<
  MarketSnapshot,
  "exaltedPerDivine" | "chaosPerDivine" | "prices"
>;

interface NinjaOverview {
  core?: { rates?: { exalted?: number; chaos?: number } };
  items?: Array<{ id: string; name: string }>;
  lines?: Array<{
    id?: string;
    name?: string;
    category?: string;
    primaryValue?: number;
    listingCount?: number;
    corrupted?: boolean;
    icon?: string;
  }>;
}

function toPrices(
  rates: { exalted?: number; chaos?: number } | undefined,
  entries: Array<[string | undefined, number | undefined]>,
): ItemPrices {
  const prices: Record<string, number> = { "Divine Orb": 1 };
  for (const [name, value] of entries) {
    if (name && value && value > 0) prices[name] = value;
  }
  if (!rates?.exalted || !rates.chaos || Object.keys(prices).length < 2) {
    throw new Error("Price data is incomplete");
  }
  return {
    exaltedPerDivine: rates.exalted,
    chaosPerDivine: rates.chaos,
    prices,
  };
}

function parseFeed(blob: string): ItemPrices {
  const feed = JSON.parse(blob) as {
    core?: NinjaOverview["core"];
    itemOverviews?: Array<{ type: string; lines: NinjaOverview["lines"] }>;
  };
  return toPrices(
    feed.core?.rates,
    (feed.itemOverviews ?? [])
      .filter((overview) => !overview.type.startsWith("Unique"))
      .flatMap((overview) => overview.lines ?? [])
      .map((line) => [line.name, line.primaryValue]),
  );
}

const overviewUrl = (kind: string, league: string, type: string) =>
  `${NINJA}/${kind}/overview?league=${encodeURIComponent(league)}&type=${type}`;

async function fetchItemPrices(league: string, get: GetJson) {
  const entries: Array<[string | undefined, number | undefined]> = [];
  let rates: { exalted?: number; chaos?: number } | undefined;
  // One at a time: poe.ninja is a free service and this is only the backup route.
  for (const type of EXCHANGE_TYPES) {
    const overview = (await get(
      overviewUrl("exchange/current", league, type),
    )) as NinjaOverview;
    rates ??= overview.core?.rates;
    const names = new Map(overview.items?.map((item) => [item.id, item.name]));
    for (const line of overview.lines ?? []) {
      entries.push([names.get(line.id ?? ""), line.primaryValue]);
    }
  }
  return toPrices(rates, entries);
}

async function fetchUniques(league: string, get: GetJson) {
  const uniques: UniqueListing[] = [];
  for (const type of UNIQUE_TYPES) {
    const overview = (await get(
      overviewUrl("stash/current/item", league, type),
    )) as NinjaOverview;
    for (const line of overview.lines ?? []) {
      if (!line.name || !line.primaryValue) continue;
      uniques.push({
        name: line.name,
        category: line.category ?? "",
        value: line.primaryValue,
        listings: line.listingCount ?? 0,
        corrupted: line.corrupted ?? false,
        // Only the game's own picture server.
        ...(line.icon?.startsWith(ART_SERVER) && { icon: line.icon }),
      });
    }
  }
  return uniques;
}

/**
 * Current prices for a league. `feed` is the price data EE2 has already downloaded; without it the
 * same numbers are collected from poe.ninja. `previous` fills in unique prices when only those fail.
 */
export async function fetchMarket(
  league: string,
  feed: string | null,
  get: GetJson,
  previous: MarketSnapshot | null,
  now: number,
): Promise<MarketSnapshot> {
  let items: ItemPrices | undefined;
  if (feed) {
    try {
      items = parseFeed(feed);
    } catch (e) {
      console.warn("[panel prices] price feed not usable", e);
    }
  }
  items ??= await fetchItemPrices(league, get);

  let uniques: UniqueListing[];
  try {
    uniques = await fetchUniques(league, get);
  } catch (e) {
    console.warn("[panel prices] unique prices not refreshed", e);
    uniques = previous?.league === league ? previous.uniques : [];
  }
  return { league, fetchedAt: now, ...items, uniques };
}

export function parseSavedMarket(
  contents: string | null,
  league: string,
): MarketSnapshot | null {
  if (!contents) return null;
  try {
    const saved = JSON.parse(contents) as Partial<MarketSnapshot>;
    const complete =
      saved.league === league &&
      typeof saved.fetchedAt === "number" &&
      typeof saved.exaltedPerDivine === "number" &&
      typeof saved.chaosPerDivine === "number" &&
      typeof saved.prices === "object" &&
      saved.prices !== null &&
      Array.isArray(saved.uniques);
    return complete ? (saved as MarketSnapshot) : null;
  } catch {
    return null;
  }
}

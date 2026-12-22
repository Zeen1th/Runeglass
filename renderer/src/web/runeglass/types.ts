export interface OcrLine {
  text: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What a line of the panel offers. Quantity is `null` when it could not be read. */
export type Reward =
  | { kind: "item"; name: string; quantity: number | null }
  | { kind: "unique"; group: string }
  | { kind: "unpriced"; name: string }
  | { kind: "unknown"; text: string };

export interface PanelRow {
  reward: Reward;
  box: Rect;
}

export interface UniqueListing {
  name: string;
  category: string;
  /** divines */
  value: number;
  listings: number;
  corrupted: boolean;
  icon?: string;
}

export type UniquePrice = Pick<UniqueListing, "name" | "value" | "icon">;

export interface MarketSnapshot {
  league: string;
  fetchedAt: number;
  exaltedPerDivine: number;
  chaosPerDivine: number;
  /** item name -> divines */
  prices: Record<string, number>;
  uniques: UniqueListing[];
}

export type PricedReward =
  | { state: "exact"; value: number; name: string }
  | {
      state: "estimate";
      value: number;
      /** The unique that `value` is the price of. */
      name: string;
      icon?: string;
      best: UniquePrice | null;
    }
  | { state: "no-price" }
  | { state: "unreadable" };

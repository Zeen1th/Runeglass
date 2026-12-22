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
}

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
  | { state: "exact"; value: number }
  | { state: "estimate"; value: number; best: number | null }
  | { state: "no-price" }
  | { state: "unreadable" };

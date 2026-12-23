import { shallowRef, type ShallowRef } from "vue";
import type { PanelErrorCode } from "@ipc/types";
import type { Catalog } from "./match";
import { findPanel, isClear, mergeRows, readRows } from "./panel";
import { priceReward, rankBest } from "./pricing";
import type {
  MarketSnapshot,
  OcrLine,
  PanelRow,
  PricedReward,
  Rect,
  Reward,
} from "./types";

const SHOW_PRICES_MS = 20_000;
const SHOW_NOT_FOUND_MS = 2_000;
const SHOW_PROBLEM_MS = 6_000;
/** Longer than three readings that each run into the reader's own time limit. */
const GIVE_UP_MS = 7_000;

export type ScanMessage =
  | "row_unreadable"
  | "not_found"
  | "no_prices"
  | "no_english"
  | "missing"
  | "failed";

/** Positions are fractions of the game window, so Windows' display scaling does not matter. */
export interface PriceRow {
  reward: Reward;
  priced: PricedReward;
  top: number;
}

export type ScanView =
  | { kind: "hidden" }
  | { kind: "scanning" }
  | { kind: "message"; message: ScanMessage }
  | {
      kind: "prices";
      rows: PriceRow[];
      best: number | null;
      market: MarketSnapshot;
      left: number;
      right: number;
      textHeight: number;
    };

export interface ScanDeps {
  capture: (scanId: number) => void;
  reread: (scanId: number, rect: Rect, scale: number) => void;
  /** Turns listening for clicks, scrolling and Esc on or off. */
  watch: (active: boolean) => void;
  catalog: () => Catalog;
  market: () => MarketSnapshot | null;
}

interface Reading {
  scanId: number;
  width: number;
  height: number;
  lines: OcrLine[];
}

export const MESSAGES: Record<PanelErrorCode, ScanMessage> = {
  "missing": "missing",
  "no-english": "no_english",
  "timeout": "failed",
  "failed": "failed",
};

/**
 * One press of the key: picture, find the panel, read it again enlarged, and once more at another
 * size if a row is still unclear.
 */
export function createScan(deps: ScanDeps) {
  const view = shallowRef({ kind: "hidden" }) as ShallowRef<ScanView>;
  let scanId = 0;
  let pass = 0;
  let rect: Rect | undefined;
  let rows: PanelRow[] = [];
  let size = { width: 1, height: 1 };
  let timer: ReturnType<typeof setTimeout> | undefined;

  function setView(next: ScanView, duration?: number, then = dismiss) {
    clearTimeout(timer);
    view.value = next;
    timer = duration ? setTimeout(then, duration) : undefined;
  }

  function dismiss() {
    if (view.value.kind === "hidden") return;
    scanId++;
    setView({ kind: "hidden" });
    deps.watch(false);
  }

  function say(message: ScanMessage) {
    setView(
      { kind: "message", message },
      message === "not_found" ? SHOW_NOT_FOUND_MS : SHOW_PROBLEM_MS,
    );
  }

  function trigger() {
    if (view.value.kind === "scanning") return;
    if (view.value.kind === "prices") {
      dismiss();
      return;
    }
    scanId++;
    pass = 1;
    rows = [];
    rect = undefined;
    setView({ kind: "scanning" }, GIVE_UP_MS, () => {
      say("failed");
    });
    deps.watch(true);
    deps.capture(scanId);
  }

  /** For messages that did not come from a scan of the whole panel. */
  function tell(message: ScanMessage) {
    scanId++;
    deps.watch(true);
    say(message);
  }

  const isCurrent = (id: number) =>
    id === scanId && view.value.kind === "scanning";

  function onLines(reading: Reading) {
    if (!isCurrent(reading.scanId)) return;
    size = { width: reading.width, height: reading.height };
    const found = readRows(reading.lines, deps.catalog());

    if (pass === 1) {
      rows = found;
      rect = findPanel(reading.lines, deps.catalog(), size) ?? undefined;
      if (!rect) {
        say("not_found");
        return;
      }
      pass = 2;
      deps.reread(scanId, rect, 2);
      return;
    }

    if (pass === 2) {
      // The enlarged reading replaces the first one, which was only good enough to find the panel.
      if (found.length) rows = found;
      if (!found.length || !rows.every(isClear)) {
        pass = 3;
        deps.reread(scanId, rect!, 3);
        return;
      }
    } else {
      rows = mergeRows(rows, found);
    }
    show();
  }

  function onError({ scanId: id, code }: { scanId: number; code: PanelErrorCode }) {
    if (!isCurrent(id)) return;
    if (rows.length) {
      show();
    } else {
      say(MESSAGES[code]);
    }
  }

  function show() {
    const market = deps.market();
    if (!market) {
      say("no_prices");
      return;
    }
    const priced = rows.map((row) => priceReward(row.reward, market));
    const heights = rows.map((row) => row.box.h).sort((a, b) => a - b);
    setView(
      {
        kind: "prices",
        market,
        best: rankBest(priced),
        rows: rows.map((row, i) => ({
          reward: row.reward,
          priced: priced[i],
          top: (row.box.y + row.box.h / 2) / size.height,
        })),
        left: Math.min(...rows.map((row) => row.box.x)) / size.width,
        right: Math.max(...rows.map((row) => row.box.x + row.box.w)) / size.width,
        textHeight: heights[heights.length >> 1] / size.height,
      },
      SHOW_PRICES_MS,
    );
  }

  return { view, trigger, dismiss, tell, onLines, onError };
}

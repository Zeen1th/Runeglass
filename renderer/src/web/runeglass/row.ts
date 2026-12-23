import type { PanelErrorCode } from "@ipc/types";
import { looksLikeReward, type Catalog } from "./match";
import { inLine, isReadable, readAll, rewardColumn, type ReadLine } from "./panel";
import type { OcrLine, Rect, Reward } from "./types";

/** All distances are in heights of the row's own text, so any screen size works. */
const PANEL_WIDTH = 34;
const HALF_ROW = 1.25;
/** Rows with many runes show them above the text, and the mouse can be on those. */
const RUNES_ABOVE = 3.6;

const right = (r: Rect) => r.x + r.w;
const middle = (r: Rect) => r.y + r.h / 2;
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[values.length >> 1];

export interface PointedRow {
  reward: Reward;
  /** Level of a skill gem, `null` when the row names one that could not be read. */
  level?: number | null;
  /** The panel from edge to edge, at the height of this row. */
  panel: Rect;
}

export type RowAnswer =
  /** `sure` is false when a row in between could have been missed. */
  | { state: "found"; row: PointedRow; sure: boolean }
  | { state: "unreadable" }
  | { state: "none" };

/** The number in "Skill Level 20: Repulsion". Most rows have none. */
export function readLevel(text: string): number | null | undefined {
  const label = /^(.*?):/.exec(text)?.[1] ?? "";
  const number = /\s([\dIlO|]{1,2})\s*$/.exec(label)?.[1];
  if (number) {
    const level = parseInt(
      number.replace(/[Il|]/g, "1").replace(/O/g, "0"),
      10,
    );
    return level >= 1 && level <= 40 ? level : null;
  }
  return /level/i.test(label) ? null : undefined;
}

const isClear = ({ reward, level }: PointedRow) =>
  reward.kind !== "unknown" &&
  level !== null &&
  (reward.kind !== "item" || reward.quantity !== null);

/** The reward the mouse is on. */
export function rowAt(
  lines: OcrLine[],
  catalog: Catalog,
  at: { x: number; y: number },
): RowAnswer {
  const all = readAll(lines, catalog);
  const within = ({ line }: ReadLine) =>
    at.x > right(line) - line.h * PANEL_WIDTH && at.x < right(line) + line.h * 1.5;

  // The game's own description can hide the other rows, so the one under the mouse is enough.
  let column = rewardColumn(all).filter(within);
  if (!column.length) {
    column = all.filter(
      (row) =>
        within(row) &&
        looksLikeReward(row.line.text, row.reward) &&
        Math.abs(middle(row.line) - at.y) < row.line.h * HALF_ROW,
    );
  }
  if (!column.length) return { state: "none" };

  const h = median(column.map((row) => row.line.h));
  const edge = median(column.map((row) => right(row.line)));
  const rows = all.filter((row) => inLine(row, edge, h) && isReadable(row, h));
  const pointed = rows
    .filter((row) => middle(row.line) >= at.y - h * HALF_ROW)
    .sort((a, b) => middle(a.line) - middle(b.line))[0];
  const above = pointed ? middle(pointed.line) - at.y : Infinity;

  if (above > h * RUNES_ABOVE) {
    const last = Math.max(...rows.map((row) => middle(row.line)));
    return at.y > last + h * RUNES_ABOVE
      ? { state: "none" }
      : { state: "unreadable" };
  }
  const { reward, line } = pointed;
  const row: PointedRow = {
    reward,
    level: readLevel(line.text),
    panel: {
      x: edge - h * 31,
      y: line.y,
      w: h * 32,
      h: line.h,
    },
  };
  return isClear(row)
    ? { state: "found", row, sure: above <= h * HALF_ROW }
    : { state: "unreadable" };
}

export interface RowReading {
  lines: OcrLine[];
  /** The part of the window that was read. */
  region: Rect;
  cursor: { x: number; y: number };
}

export interface RowCheckDeps<Press> {
  reread: (id: number, region: Rect, scale: number) => void;
  catalog: () => Catalog;
  found: (row: PointedRow, press: Press) => void;
  failed: (problem: "unreadable" | PanelErrorCode) => void;
}

/** One press of the price check key over a reward: read, and once more enlarged when in doubt. */
export function createRowCheck<Press>(deps: RowCheckDeps<Press>) {
  // Counts down so that it never meets the numbers of whole panel scans.
  let id = -1;
  let waiting: { reading: RowReading; press: Press; first: RowAnswer } | null =
    null;

  function cancel() {
    waiting = null;
    id--;
  }

  function finish(answer: RowAnswer, press: Press) {
    cancel();
    if (answer.state === "found") deps.found(answer.row, press);
    else if (answer.state === "unreadable") deps.failed("unreadable");
  }

  function start(reading: RowReading, press: Press) {
    cancel();
    const first = rowAt(reading.lines, deps.catalog(), reading.cursor);
    if (first.state === "none" || (first.state === "found" && first.sure)) {
      finish(first, press);
      return;
    }
    waiting = { reading, press, first };
    deps.reread(id, reading.region, 3);
  }

  function onLines({ scanId, lines }: { scanId: number; lines: OcrLine[] }) {
    if (scanId !== id || !waiting) return;
    const { reading, press, first } = waiting;
    const second = rowAt(lines, deps.catalog(), reading.cursor);
    if (
      first.state === "found" &&
      second.state === "found" &&
      (JSON.stringify(first.row.reward) !== JSON.stringify(second.row.reward) ||
        first.row.level !== second.row.level) &&
      !second.sure
    ) {
      finish({ state: "unreadable" }, press);
      return;
    }
    finish(second.state === "none" ? first : second, press);
  }

  function onError({ scanId, code }: { scanId: number; code: PanelErrorCode }) {
    if (scanId !== id || !waiting) return;
    cancel();
    deps.failed(code);
  }

  return { start, onLines, onError, cancel };
}

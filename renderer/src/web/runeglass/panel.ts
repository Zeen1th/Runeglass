import { looksLikeReward, matchReward, type Catalog } from "./match";
import type { OcrLine, PanelRow, Rect, Reward } from "./types";

export interface ReadLine {
  line: OcrLine;
  reward: Reward;
}

const right = (r: Rect) => r.x + r.w;
const middle = (r: Rect) => r.y + r.h / 2;
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[values.length >> 1];

/** The recogniser sometimes returns one row as two lines, e.g. "3x" and "Chaos Orb". */
function joinSplitLines(lines: OcrLine[]): OcrLine[] {
  const joined: OcrLine[] = [];
  for (const line of [...lines].sort((a, b) => a.x - b.x)) {
    const left = joined.find((other) => {
      const h = Math.min(other.h, line.h);
      const gap = line.x - right(other);
      return (
        Math.abs(middle(other) - middle(line)) < h * 0.5 &&
        gap > -h &&
        gap < h * 1.5
      );
    });
    if (!left) {
      joined.push({ ...line });
      continue;
    }
    const top = Math.min(left.y, line.y);
    left.text += ` ${line.text}`;
    left.h = Math.max(left.y + left.h, line.y + line.h) - top;
    left.y = top;
    left.w = right(line) - left.x;
  }
  return joined.sort((a, b) => a.y - b.y);
}

/** Largest set of rewards stacked in one right-aligned column, top to bottom. */
export function rewardColumn(lines: ReadLine[]): ReadLine[] {
  const rewards = lines.filter((l) => looksLikeReward(l.line.text, l.reward));
  let best: ReadLine[] = [];
  for (const anchor of rewards) {
    const h = anchor.line.h;
    const aligned = rewards.filter(
      (r) => Math.abs(right(r.line) - right(anchor.line)) < h * 0.6,
    );
    // Rows can be two lines tall, and a few in between may be unreadable.
    let run: ReadLine[] = [];
    for (const row of aligned) {
      const previous = run.at(-1);
      const gap = previous ? middle(row.line) - middle(previous.line) : 0;
      if (previous && gap > h * 16) run = [];
      if (!previous || gap > h * 0.8) run = [...run, row];
      if (run.length > best.length) best = run;
    }
  }
  return best.length >= 2 ? best : [];
}

export const readAll = (lines: OcrLine[], catalog: Catalog): ReadLine[] =>
  joinSplitLines(lines).map((line) => ({
    line,
    reward: matchReward(line.text, catalog),
  }));

/** Whether a line ends where the panel's rewards end. */
export const inLine = ({ line }: ReadLine, edge: number, h: number) =>
  Math.abs(right(line) - edge) < h * 1.5;

/** Whether a line is a row's text and not a rune or a stain read as letters. */
export const isReadable = ({ line, reward }: ReadLine, h: number) =>
  reward.kind !== "unknown" ||
  (/[a-z]{3}/i.test(line.text) && line.h > h * 0.6 && line.h < h * 1.6);

function rowSpacing(column: ReadLine[]): number {
  return median(
    column.slice(1).map((row, i) => middle(row.line) - middle(column[i].line)),
  );
}

/** The area to read again, enlarged: every reward found, plus room for rows that were missed. */
export function findPanel(
  lines: OcrLine[],
  catalog: Catalog,
  size: { width: number; height: number },
): Rect | null {
  const column = rewardColumn(readAll(lines, catalog));
  if (!column.length) return null;

  const h = median(column.map((r) => r.line.h));
  const spacing = Math.max(rowSpacing(column), h * 2);
  const x0 = Math.max(0, Math.min(...column.map((r) => r.line.x)) - h * 8);
  const x1 = Math.min(size.width, Math.max(...column.map((r) => right(r.line))) + h);
  const y0 = Math.max(0, column[0].line.y - spacing * 2);
  const y1 = Math.min(
    size.height,
    column.at(-1)!.line.y + column.at(-1)!.line.h + spacing * 2,
  );
  return {
    x: Math.floor(x0),
    y: Math.floor(y0),
    w: Math.floor(x1) - Math.floor(x0),
    h: Math.floor(y1) - Math.floor(y0),
  };
}

/** Every row of the panel from top to bottom. Rows that are clearly there but unclear stay in. */
export function readRows(lines: OcrLine[], catalog: Catalog): PanelRow[] {
  const all = readAll(lines, catalog);
  const column = rewardColumn(all);
  if (!column.length) return [];

  const h = median(column.map((r) => r.line.h));
  const edge = median(column.map((r) => right(r.line)));
  const spacing = Math.max(rowSpacing(column), h * 2);
  const top = middle(column[0].line) - spacing * 1.5;
  const bottom = middle(column.at(-1)!.line) + spacing * 1.5;

  return all
    .filter((row) => {
      const inside = middle(row.line) > top && middle(row.line) < bottom;
      return inLine(row, edge, h) && inside && isReadable(row, h);
    })
    .map(({ line, reward }) => ({
      reward,
      box: { x: line.x, y: line.y, w: line.w, h: line.h },
    }));
}

const certainty = (reward: Reward) =>
  reward.kind === "unknown"
    ? 0
    : reward.kind === "item" && reward.quantity === null
      ? 1
      : 2;

export const isClear = (row: PanelRow) => certainty(row.reward) === 2;

/**
 * Combines two readings of the same panel. The clearer answer for a row wins; when both are clear
 * but disagree, neither can be trusted.
 */
export function mergeRows(first: PanelRow[], second: PanelRow[]): PanelRow[] {
  const merged = first.map((row) => {
    const other = second.find(
      (r) => Math.abs(middle(r.box) - middle(row.box)) < row.box.h * 0.6,
    );
    if (!other) return row;
    if (certainty(other.reward) > certainty(row.reward)) return other;
    if (
      isClear(row) &&
      isClear(other) &&
      JSON.stringify(row.reward) !== JSON.stringify(other.reward)
    ) {
      return { ...row, reward: { kind: "unknown", text: "" } as Reward };
    }
    return row;
  });
  const missing = second.filter(
    (r) =>
      isClear(r) &&
      !first.some((f) => Math.abs(middle(f.box) - middle(r.box)) < f.box.h * 0.6),
  );
  return [...merged, ...missing].sort((a, b) => a.box.y - b.box.y);
}

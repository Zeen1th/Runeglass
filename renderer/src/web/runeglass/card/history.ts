export interface HistoryPoint {
  daysAgo: number;
  value: number;
}
export interface History {
  points: HistoryPoint[];
  /** Percent from the first point to now. */
  change: number;
  direction: "up" | "down" | "steady";
}

/** Price now, and how far each of the last days was from the price a week ago, in percent. */
interface Week {
  now: number;
  changes: Array<number | null>;
}

const STEADY_PERCENT = 2;

/** Value on each day, oldest first. The day everything is measured from comes before the listed ones. */
function values({ now, changes }: Week): Array<number | null> {
  const days = changes[0] === null ? [null, ...changes] : [0, ...changes];
  const last = changes.at(-1);
  if (last === null || last === undefined || last <= -100) return [];
  return days.map((change) =>
    change === null ? null : (now * (100 + change)) / (100 + last),
  );
}

/**
 * Seven days of prices in divines, or counted in another currency when its own
 * week is given: that one moves too, so its price today would skew older days.
 */
export function priceHistory(item: Week, unit?: Week): History | null {
  const own = values(item);
  const per = unit && values(unit);
  if (per && per.length !== own.length) return null;

  const points = own.flatMap((value, i) => {
    const divisor = per ? per[i] : 1;
    return value === null || !divisor
      ? []
      : [{ daysAgo: own.length - 1 - i, value: value / divisor }];
  });
  if (points.length < 2 || !points[0].value) return null;

  const change = (points.at(-1)!.value / points[0].value - 1) * 100;
  return {
    points,
    change,
    direction:
      Math.abs(change) < STEADY_PERCENT ? "steady" : change > 0 ? "up" : "down",
  };
}

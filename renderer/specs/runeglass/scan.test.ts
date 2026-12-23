import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import userPanel from "./fixtures/user-panel.json";
import { createCatalog } from "@/web/runeglass/match";
import { createScan } from "@/web/runeglass/scan";
import type { MarketSnapshot, OcrLine } from "@/web/runeglass/types";

const catalog = createCatalog({
  items: ["The Greatwolf's Rune of Willpower", "The Greatwolf's Rune of Claws"],
  gems: [],
});
const market: MarketSnapshot = {
  league: "L",
  fetchedAt: 0,
  exaltedPerDivine: 300,
  chaosPerDivine: 30,
  prices: {
    "The Greatwolf's Rune of Willpower": 8 / 300,
    "The Greatwolf's Rune of Claws": 6 / 300,
  },
  uniques: [],
};
const screen = { width: 2560, height: 1440 };

function setup(over: { market?: () => null } = {}) {
  const deps = {
    capture: vi.fn(),
    reread: vi.fn(),
    watch: vi.fn(),
    catalog: () => catalog,
    market: () => market as MarketSnapshot | null,
    ...over,
  };
  const scan = createScan(deps);
  const answer = (lines: OcrLine[] = userPanel.lines, scanId?: number) =>
    scan.onLines({
      scanId: scanId ?? deps.capture.mock.lastCall![0],
      lines,
      ...screen,
    });
  return { deps, scan, answer };
}

beforeEach(() => vi.useFakeTimers({ now: 1000 }));
afterEach(() => vi.useRealTimers());

describe("scan", () => {
  it("captures once, reads the panel again enlarged and shows prices", () => {
    const { deps, scan, answer } = setup();
    scan.trigger();
    expect(scan.view.value.kind).toBe("scanning");
    answer();
    expect(deps.reread).toHaveBeenCalledTimes(1);
    expect(deps.reread.mock.lastCall![2]).toBe(2);
    answer();
    const view = scan.view.value;
    if (view.kind !== "prices") throw new Error(view.kind);
    expect(view.rows).toHaveLength(8);
    expect(view.best).toBe(0);
    expect(view.rows[0].top).toBeCloseTo((userPanel.lines[1].y + userPanel.lines[1].h / 2) / 1440, 5);
    expect(deps.capture).toHaveBeenCalledTimes(1);
    expect(deps.watch).toHaveBeenLastCalledWith(true);
  });

  it("reads a third time only when a row is unclear, then keeps the ?", () => {
    const { deps, scan, answer } = setup();
    const blurred = (userPanel.lines as OcrLine[]).map((l, i) => (i === 3 ? { ...l, text: "Unxqxe Swxrd" } : l));
    scan.trigger();
    answer();
    answer(blurred);
    expect(deps.reread).toHaveBeenCalledTimes(2);
    expect(deps.reread.mock.lastCall![2]).toBe(3);
    answer(blurred);
    const view = scan.view.value;
    if (view.kind !== "prices") throw new Error(view.kind);
    expect(view.rows[2].priced.state).toBe("unreadable");
  });

  it("ignores a second press while scanning and hides on a press when shown", () => {
    const { deps, scan, answer } = setup();
    scan.trigger();
    scan.trigger();
    expect(deps.capture).toHaveBeenCalledTimes(1);
    answer();
    answer();
    scan.trigger();
    expect(scan.view.value.kind).toBe("hidden");
    expect(deps.capture).toHaveBeenCalledTimes(1);
    expect(deps.watch).toHaveBeenLastCalledWith(false);
  });

  it("drops late answers after being dismissed", () => {
    const { deps, scan, answer } = setup();
    scan.trigger();
    const old = deps.capture.mock.lastCall![0];
    scan.dismiss();
    answer(userPanel.lines, old);
    expect(scan.view.value.kind).toBe("hidden");
    scan.trigger();
    scan.onError({ scanId: old, code: "failed" });
    answer(userPanel.lines, old);
    expect(scan.view.value.kind).toBe("scanning");
    expect(deps.reread).not.toHaveBeenCalled();
  });

  it("expires after 20 seconds", () => {
    const { scan, answer } = setup();
    scan.trigger();
    answer();
    answer();
    vi.advanceTimersByTime(19_900);
    expect(scan.view.value.kind).toBe("prices");
    vi.advanceTimersByTime(200);
    expect(scan.view.value.kind).toBe("hidden");
  });

  it("says when there is no panel, for two seconds", () => {
    const { scan, answer } = setup();
    scan.trigger();
    answer([]);
    expect(scan.view.value).toMatchObject({ kind: "message", message: "not_found" });
    vi.advanceTimersByTime(2_100);
    expect(scan.view.value.kind).toBe("hidden");
  });

  it("scans again when pressed while a message is up", () => {
    const { deps, scan, answer } = setup();
    scan.trigger();
    answer([]);
    scan.trigger();
    expect(deps.capture).toHaveBeenCalledTimes(2);
  });

  it("says when prices are not there yet", () => {
    const { scan, answer } = setup({ market: () => null });
    scan.trigger();
    answer();
    answer();
    expect(scan.view.value).toMatchObject({ kind: "message", message: "no_prices" });
  });

  it.each(["timeout", "missing", "no-english", "failed"] as const)("explains %s", (code) => {
    const { deps, scan } = setup();
    scan.trigger();
    scan.onError({ scanId: deps.capture.mock.lastCall![0], code });
    expect(scan.view.value).toMatchObject({
      kind: "message",
      message: { "timeout": "failed", "missing": "missing", "no-english": "no_english", "failed": "failed" }[code],
    });
  });

  it("still shows the first reading when the second one fails", () => {
    const { deps, scan, answer } = setup();
    scan.trigger();
    answer();
    scan.onError({ scanId: deps.capture.mock.lastCall![0], code: "timeout" });
    expect(scan.view.value.kind).toBe("prices");
  });

  it("does not hang when no answer ever comes", () => {
    const { scan } = setup();
    scan.trigger();
    vi.advanceTimersByTime(8_000);
    expect(scan.view.value.kind).toBe("message");
  });
});

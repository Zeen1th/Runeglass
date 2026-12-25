import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupTests } from "@specs/vitest.setup";
import { init } from "@/assets/data";
import { parseClipboard } from "@/parser";
import { Host } from "@/web/background/IPC";
import { createPresets } from "@/web/price-check/filters/create-presets";
import { useTradeApi } from "@/web/price-check/trade/trade-api";
import { ItemAllTheModifierTypes } from "../Parser/items";

vi.mock("@/web/background/Leagues", () => ({
  useLeagues: () => ({ selectedId: { value: "Standard" } }),
}));
vi.mock("@/web/price-check/trade/common", async (original) => ({
  ...(await original<object>()),
  getTradeEndpoint: () => "trade.invalid",
}));

describe("a search the trade site finds too complex", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    setupTests();
    await init("en");
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is sent once more, shorter, even when that has to wait", async () => {
    const sent: string[] = [];
    vi.useFakeTimers();
    vi.spyOn(Host, "proxy").mockImplementation(async (_url, init) => {
      const body = String(init!.body);
      sent.push(body);
      const answer = body.includes('"crafted.')
        ? { error: { message: "Query is too complex. Use fewer filters." } }
        : { id: "q", result: [], total: 0 };
      return new Response(JSON.stringify(answer)) as never;
    });
    const item = parseClipboard(
      ItemAllTheModifierTypes.rawText,
    )._unsafeUnwrap();
    const { filters, stats } = createPresets(item, {
      league: "Standard",
      currency: null as never,
      collapseListings: "app",
      listingType: "securable",
      activateStockFilter: false,
      searchStatRange: 10,
      useEn: true,
      defaultAllSelected: false,
    }).presets[0];
    const { search, error, searchResult } = useTradeApi();

    await search(filters, stats, item);
    expect(error.value).toMatch(/^Retry after \d+ seconds$/);
    vi.advanceTimersByTime(6000);
    await Promise.resolve();
    await search(filters, stats, item);

    expect(error.value).toBeNull();
    expect(searchResult.value!.total).toBe(0);
    expect(sent).toHaveLength(2);
    expect(sent[1]).not.toContain('"crafted.');
  });
});

import { onUnmounted, shallowRef, watch } from "vue";
import { useLeagues } from "@/web/background/Leagues";
import { Host } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import { fetchMarket, parseSavedMarket } from "./market";
import type { MarketSnapshot } from "./types";

const MINUTE = 60_000;
const REFRESH_AFTER = 31 * MINUTE;
/** How long EE2's own feed gets to arrive before poe.ninja is asked for the same prices. */
const FEED_PATIENCE = 20_000;
const RETRY_AFTER = 10 * MINUTE;
const IN_USE = 20 * MINUTE;

async function getJson(url: string): Promise<unknown> {
  const response = await Host.proxy(url, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${response.status} from ${url}`);
  return await response.json();
}

/** Keeps the prices for the panel up to date while the game is being played. */
export function useMarket() {
  const { selectedId } = useLeagues();
  const { feed, isLoading, queuePricesFetch } = usePoeninja();
  const market = shallowRef<MarketSnapshot | null>(null);
  let lastUsed = 0;
  let lastAttempt = 0;
  let loading: string | undefined;

  const currentFeed = () =>
    feed.value?.league === selectedId.value ? feed.value : undefined;
  const isStale = () =>
    !market.value || Date.now() - market.value.fetchedAt > REFRESH_AFTER;

  async function refresh() {
    const league = selectedId.value;
    if (!league || loading === league) return;
    loading = league;
    lastAttempt = Date.now();
    try {
      const fresh = await fetchMarket(
        league,
        currentFeed()?.blob ?? null,
        getJson,
        market.value,
        Date.now(),
      );
      if (league !== selectedId.value) return;
      market.value = fresh;
      Host.sendEvent({
        name: "CLIENT->MAIN::panel-market-save",
        payload: { contents: JSON.stringify(fresh) },
      });
    } catch (e) {
      console.warn("[panel prices] no fresh prices", e);
    } finally {
      if (loading === league) loading = undefined;
    }
  }

  /** Call when the prices are about to matter. */
  function touch() {
    lastUsed = Date.now();
    // Asking again would cancel a download that is under way and start it over.
    if (!isLoading.value) queuePricesFetch();
  }

  const saved = Host.onEvent("MAIN->CLIENT::panel-market", ({ contents }) => {
    if (market.value || !selectedId.value) return;
    market.value = parseSavedMarket(contents, selectedId.value);
  });
  const started = Date.now();
  watch(
    selectedId,
    (league) => {
      market.value = null;
      lastAttempt = 0;
      if (!league) return;
      Host.sendEvent({
        name: "CLIENT->MAIN::panel-market-load",
        payload: undefined,
      });
    },
    { immediate: true },
  );
  watch(feed, () => {
    if (currentFeed()) refresh();
  });
  const backup = setInterval(() => {
    const now = Date.now();
    if (
      isStale() &&
      now - lastUsed < IN_USE &&
      now - started > FEED_PATIENCE &&
      now - lastAttempt > RETRY_AFTER
    ) {
      refresh();
    }
  }, FEED_PATIENCE);

  onUnmounted(() => {
    saved.abort();
    clearInterval(backup);
  });
  return { market, touch };
}

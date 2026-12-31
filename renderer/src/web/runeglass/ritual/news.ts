const FORGET_AFTER = 3 * 60_000;

/**
 * Says whether something is worth a sound. The window of favours is opened, covered by a tooltip and
 * opened again all the time, and the same item should not be announced each time.
 */
export function createNews(now: () => number = Date.now) {
  let told = new Set<string>();
  let lastOpen = 0;
  return {
    /** `places` names each find together with where it lies. */
    hasNew(places: string[]): boolean {
      if (now() - lastOpen > FORGET_AFTER) told = new Set();
      lastOpen = now();
      const fresh = places.filter((place) => !told.has(place));
      for (const place of fresh) told.add(place);
      return fresh.length > 0;
    },
  };
}

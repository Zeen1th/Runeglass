const PERMANENT = new Set(["Standard", "Hardcore", "標準模式", "專家模式"]);
const isHardcore = (id: string) => /^(HC|Hardcore)\b/.test(id);
const isVariant = (id: string) => /\b(SSF|Ruthless)\b|\(PL\d+\)$/.test(id);

/** The running challenge league. The trade site lists it before older ones. */
export function newestLeague(ids: string[], hardcore = false) {
  return ids.find(
    (id) => !PERMANENT.has(id) && !isVariant(id) && isHardcore(id) === hardcore,
  );
}

/**
 * Moves to a league once, when it first shows up, so a league picked by hand
 * stays until the next one starts. Private leagues are never left.
 */
export function followLeague(
  ids: string[],
  current: string | undefined,
  lastSeen: string | undefined,
): { league: string | undefined; newest: string | undefined } {
  const newest = newestLeague(ids);
  const keep = (league = current) => ({ league, newest: newest ?? lastSeen });

  if (current && isVariant(current)) return keep();
  const alive = current !== undefined && ids.includes(current);
  if (alive && (!newest || newest === lastSeen)) return keep();
  if (alive && lastSeen === undefined && current === newestLeague(ids, true))
    return keep();

  const wasHardcore = current !== undefined && isHardcore(current);
  return keep(
    (wasHardcore ? newestLeague(ids, true) : undefined) ?? newest ?? ids[0],
  );
}

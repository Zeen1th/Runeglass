import { computed, shallowRef } from "vue";

export interface TotalEntry {
  id: number;
  name: string;
  icon: string;
  count: number;
  /** divines, for all of them together */
  value: number;
  estimate: boolean;
}

/** The items the player is adding up. Lives until cleared or the app closes. */
export function createTotal() {
  const entries = shallowRef<TotalEntry[]>([]);
  let nextId = 1;

  function add(item: Omit<TotalEntry, "id">) {
    // Two rares can share a name and still be different items.
    const same = item.estimate
      ? undefined
      : entries.value.find((e) => !e.estimate && e.name === item.name);
    entries.value = same
      ? entries.value.map((e) =>
          e === same
            ? { ...e, count: e.count + item.count, value: e.value + item.value }
            : e,
        )
      : [...entries.value, { ...item, id: nextId++ }];
  }

  return {
    entries,
    sum: computed(() => entries.value.reduce((sum, e) => sum + e.value, 0)),
    estimate: computed(() => entries.value.some((e) => e.estimate)),
    add,
    remove(id: number) {
      entries.value = entries.value.filter((e) => e.id !== id);
    },
    clear() {
      entries.value = [];
    },
  };
}

export const runningTotal = createTotal();

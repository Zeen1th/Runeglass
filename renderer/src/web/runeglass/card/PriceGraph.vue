<template>
  <div :class="[$style.graph, $style[history.direction]]">
    <div :class="$style.label">
      <template v-if="shown">
        <div :class="$style.main">
          <money-text :value="{ amount: round(shown.value), currency }" />
        </div>
        <div :class="$style.sub">{{ when(shown.daysAgo) }}</div>
      </template>
      <template v-else>
        <div :class="$style.main">
          <i class="fas" :class="[ARROW[history.direction], $style.arrow]" />
          {{ t(`price_card.${history.direction}`, [percent]) }}
        </div>
        <div :class="$style.sub">
          {{ t("price_card.last_days", [history.points[0].daysAgo]) }}
        </div>
      </template>
    </div>
    <div
      :class="$style.plot"
      role="img"
      :aria-label="summary"
      @pointermove="point"
      @pointerleave="shown = null"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <line x1="0" x2="100" :y1="spots[0].y" :y2="spots[0].y" />
        <path :class="$style.area" :d="`${line}V100H0Z`" />
        <path :class="$style.line" :d="line" />
      </svg>
      <span
        v-if="shown"
        :class="$style.cross"
        :style="{ left: `${marked.x}%` }"
      />
      <span
        :class="$style.dot"
        :style="{ left: `${marked.x}%`, top: `${marked.y}%` }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { DisplayValue } from "../pricing";
import type { History, HistoryPoint } from "./history";
import MoneyText from "./MoneyText.vue";

const props = defineProps<{
  history: History;
  currency: DisplayValue["currency"];
}>();
const { t } = useI18n();

const ARROW = {
  up: "fa-arrow-up",
  down: "fa-arrow-down",
  steady: "fa-arrow-right",
};

/** Smallest height of the plot as a share of the price, so a tiny move stays a tiny move. */
const LEAST_RANGE = 0.15;

const spots = computed(() => {
  const { points } = props.history;
  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const range = Math.max(high - low, high * LEAST_RANGE);
  const middle = (low + high) / 2;
  const span = points[0].daysAgo;
  return points.map((p) => ({
    x: 100 - (p.daysAgo / span) * 100,
    y: 50 - ((p.value - middle) / range) * 76,
  }));
});
const line = computed(
  () => "M" + spots.value.map(({ x, y }) => `${x} ${y}`).join("L"),
);

const shown = shallowRef<HistoryPoint | null>(null);
watch(
  () => props.history,
  () => (shown.value = null),
);
const marked = computed(
  () =>
    spots.value[
      shown.value
        ? props.history.points.indexOf(shown.value)
        : spots.value.length - 1
    ] ?? spots.value[0],
);

function point(e: PointerEvent) {
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
  const x = ((e.clientX - box.x) / box.width) * 100;
  let nearest = 0;
  spots.value.forEach((spot, i) => {
    if (Math.abs(spot.x - x) < Math.abs(spots.value[nearest].x - x))
      nearest = i;
  });
  shown.value = props.history.points[nearest];
}

const percent = computed(() => Math.round(Math.abs(props.history.change)));
const round = (value: number) =>
  String(value >= 1000 ? Math.round(value) : Number(value.toPrecision(3)));
const when = (days: number) =>
  days === 0
    ? t("price_card.now")
    : days === 1
      ? t("price_card.yesterday")
      : t("price_card.days_ago", [days]);

const summary = computed(() => {
  const { points, direction } = props.history;
  const from = `${round(points[0].value)} ${when(points[0].daysAgo)}`;
  const to = `${round(points.at(-1)!.value)} ${when(0)}`;
  return `${t(`price_card.${direction}`, [percent.value])}: ${from}, ${to}`;
});
</script>

<style lang="postcss" module>
.graph {
  --trend: #b3a58a;
  display: grid;
  flex: none;
  grid-template-columns: 6.25rem minmax(0, 1fr);
  align-items: center;
  gap: 0.75rem;
  height: 3.75rem;
  padding: 0 1rem 0 0.75rem;
  border-top: 1px solid #342c20;
}

.up {
  --trend: #6cbf6a;
}
.down {
  --trend: #e8705a;
}

.label {
  white-space: nowrap;
}

.main {
  display: flex;
  align-items: center;
  height: 1.5rem;
  font-size: 1.0625rem;
  color: #f8efdc;
}

.arrow {
  margin-right: 0.4em;
  font-size: 0.8em;
  color: var(--trend);
}

.sub {
  font-size: 0.8125rem;
  line-height: 1.1;
  color: #a3967d;
}

.plot {
  position: relative;
  height: 3.25rem;
  cursor: crosshair;

  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  line {
    stroke: #4c4231;
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
}

.line {
  fill: none;
  stroke: var(--trend);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}

.area {
  fill: var(--trend);
  opacity: 0.1;
}

.cross {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background: #8d8069;
}

.dot {
  position: absolute;
  width: 0.5rem;
  height: 0.5rem;
  margin: -0.25rem;
  background: var(--trend);
  border-radius: 50%;
  box-shadow: 0 0 0 2px #1f1912;
}
</style>

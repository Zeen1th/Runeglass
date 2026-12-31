<template>
  <div :class="$style.layer">
    <template v-if="shown">
      <div
        v-for="mark in shown.marks"
        :key="mark.place"
        :class="[$style.frame, !mark.sure && $style.unsure]"
        :style="mark.frame"
      ></div>
      <ul :class="$style.notices" :style="shown.notices" role="status">
        <li
          v-for="mark in shown.marks"
          :key="mark.place"
          :class="$style.notice"
        >
          <span :class="$style.art"><item-art :src="mark.item.icon" /></span>
          <span :class="$style.words">
            <span
              :class="mark.item.namespace === 'UNIQUE' ? $style.unique : ''"
              >{{ mark.item.label }}</span
            >
            <span v-if="!mark.sure" :class="$style.maybe">{{
              t("ritual_alert.maybe")
            }}</span>
          </span>
          <money-text
            v-if="mark.price"
            :class="$style.price"
            :value="mark.price"
            about
          />
        </li>
      </ul>
    </template>
    <div v-else-if="stopped" :class="$style.stopped" role="status">
      {{ stopped }}
    </div>
  </div>
</template>

<script lang="ts">
import type { WidgetSpec } from "@/web/overlay/interfaces";
import { createRitualAlertWidget, RITUAL_ALERT } from "./widget";

export default {
  widget: {
    type: RITUAL_ALERT,
    instances: "single",
    initInstance: createRitualAlertWidget,
  } satisfies WidgetSpec,
};
</script>

<script setup lang="ts">
import { computed, inject, onUnmounted, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import type { IpcEventPayload } from "@ipc/types";
import { Host } from "@/web/background/IPC";
import { usePoeninja } from "@/web/background/Prices";
import type { WidgetManager } from "@/web/overlay/interfaces";
import MoneyText from "../card/MoneyText.vue";
import ItemArt from "../ItemArt.vue";
import { formatValue } from "../pricing";
import { useMarket } from "../useMarket";
import { chime } from "./chime";
import { createNews } from "./news";
import { gatherPictures } from "./pictures";
import { itemKey, marketValue, type Watchable } from "./watch-list";
import type { RitualAlertWidget } from "./widget";

const COLUMNS = 12;
/** From the grid to just past the frame of the window, in cells. */
const MARGIN = 0.8;
const NOTICE_WIDTH = 330;
const TRY_AGAIN_AFTER = 5 * 60_000;
const STOPPED_FOR = 12_000;

const props = defineProps<{ config: RitualAlertWidget }>();
const wm = inject<WidgetManager>("wm")!;
const { t } = useI18n();
const { market, touch } = useMarket();
const { xchgRateCurrency } = usePoeninja();

type Seen = IpcEventPayload<"MAIN->CLIENT::ritual-seen">;
const seen = shallowRef<Seen | null>(null);
let items: Watchable[] = [];

let listId = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
async function sendList() {
  // The app can also be open in a browser, which must not switch the overlay's list.
  if (!Host.isElectron) return;
  clearTimeout(retry);
  const id = ++listId;
  seen.value = null;
  const list = props.config.enabled
    ? await gatherPictures(props.config.items)
    : { pictures: [], items: [], incomplete: false };
  if (id !== listId) return;
  items = list.items;
  Host.sendEvent({
    name: "CLIENT->MAIN::ritual-watch",
    payload: { listId: id, pictures: list.pictures },
  });
  if (list.incomplete) retry = setTimeout(sendList, TRY_AGAIN_AFTER);
}
watch(
  () => JSON.stringify([props.config.enabled, props.config.items.map(itemKey)]),
  sendList,
  { immediate: true },
);

const news = createNews();
const stopped = shallowRef("");
let stoppedTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = [
  Host.onEvent("MAIN->CLIENT::ritual-seen", (event) => {
    if (event.listId !== listId || !props.config.enabled) return;
    seen.value = event.favours?.finds.length ? event : null;
    if (!event.favours) return;
    touch();
    const places = event.favours.finds.map(
      ({ item, column, row }) => `${itemKey(items[item])} ${column},${row}`,
    );
    if (news.hasNew(places) && props.config.sound) chime();
  }),
  Host.onEvent("MAIN->CLIENT::ritual-stopped", ({ code }) => {
    if (!props.config.enabled || !Host.isElectron) return;
    stopped.value =
      code === "missing"
        ? t("panel_prices.message.missing")
        : t("ritual_alert.stopped");
    clearTimeout(stoppedTimer);
    stoppedTimer = setTimeout(() => {
      stopped.value = "";
    }, STOPPED_FOR);
  }),
];
onUnmounted(() => {
  for (const listener of listeners) listener.abort();
  clearTimeout(retry);
  clearTimeout(stoppedTimer);
});

const shown = computed(() => {
  if (!seen.value?.favours) return undefined;
  const { favours, width, height } = seen.value;
  const { size } = wm;
  const kx = size.value.width / width;
  const ky = size.value.height / height;
  const px = (value: number) => `${value.toFixed(1)}px`;

  const marks = favours.finds.map(({ item: index, column, row, sure }) => {
    const item = items[index];
    const value = marketValue(item, market.value);
    return {
      item,
      sure,
      place: `${itemKey(item)} ${column},${row}`,
      price:
        value !== undefined && market.value
          ? formatValue(
              value,
              market.value,
              xchgRateCurrency.value?.id === "chaos" ? "chaos" : "exalted",
            )
          : undefined,
      frame: {
        left: px((favours.x + column * favours.cell) * kx),
        top: px((favours.y + row * favours.cell) * ky),
        width: px(item.w * favours.cell * kx),
        height: px(item.h * favours.cell * ky),
      },
    };
  });

  const right = (favours.x + (COLUMNS + MARGIN) * favours.cell) * kx;
  const left = (favours.x - MARGIN * favours.cell) * kx;
  const fits = right + NOTICE_WIDTH <= size.value.width;
  return {
    marks,
    notices: {
      top: px(favours.y * ky),
      ...(fits
        ? { left: px(right) }
        : { right: px(size.value.width - Math.max(left, NOTICE_WIDTH)) }),
    },
  };
});

watch(
  () => Boolean(shown.value || stopped.value),
  (wanted) => {
    // Not through `wm.show`, which would close the price card of the item just looked up.
    props.config.wmWants = wanted ? "show" : "hide";
  },
  { immediate: true },
);
</script>

<style lang="postcss" module>
.layer {
  position: absolute;
  inset: 0;
  overflow: hidden;
  font-family: Fontin, FrizQuadrataC, serif;
  color: #f3e9d6;
  pointer-events: none;
  user-select: none;
}

/* Around the cell and never on it: the item in it is looked at again every second. */
.frame {
  position: absolute;
  outline: 3px solid #ffd873;
  outline-offset: 1px;
  box-shadow: 0 0 0 6px rgb(23 18 12 / 0.9);
  animation: call 520ms cubic-bezier(0.22, 1, 0.36, 1) 3;
}

.unsure {
  outline-style: dashed;
}

.notices {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  animation: arrive 200ms cubic-bezier(0.16, 1, 0.3, 1);
}

.notice {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  max-width: 20rem;
  padding: 0.5rem 0.9rem 0.5rem 0.6rem;
  font-size: 1.125rem;
  line-height: 1.2;
  background: rgb(23 18 12 / 0.96);
  border: 1px solid #e6bd5c;
  border-radius: 2px;
  box-shadow: 0 4px 14px rgb(0 0 0 / 0.5);
}

.art {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 3.25rem;
  height: 2.5rem;
}

.words {
  display: flex;
  flex-direction: column;
  text-wrap: balance;
}

.unique {
  color: #e08a4a;
}

.maybe {
  margin-top: 0.15rem;
  font-size: 0.875rem;
  color: #c4b496;
}

.price {
  margin-left: auto;
  font-size: 1.375rem;
  font-weight: bold;
}

.stopped {
  position: absolute;
  top: 14%;
  left: 50%;
  max-width: 40rem;
  padding: 0.7rem 1.1rem;
  font-size: 1.1rem;
  line-height: 1.35;
  text-align: center;
  text-wrap: balance;
  background: rgb(23 18 12 / 0.95);
  border: 1px solid rgb(196 180 150 / 0.35);
  border-radius: 2px;
  transform: translateX(-50%);
}

@keyframes call {
  from {
    outline-color: #fff6da;
    outline-offset: 12px;
  }
}

@keyframes arrive {
  from {
    opacity: 0;
    transform: translateY(-0.4rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .frame,
  .notices {
    animation: none;
  }
}
</style>

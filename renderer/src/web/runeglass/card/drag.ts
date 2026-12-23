import { computed, onUnmounted, shallowRef, type Ref } from "vue";

export interface Point {
  x: number;
  y: number;
}
export interface Size {
  width: number;
  height: number;
}

/** Nearest place that keeps the whole card on the screen. */
export function clampToScreen(at: Point, card: Size, screen: Size, gap = 8) {
  const fit = (value: number, card: number, screen: number) =>
    Math.round(Math.max(gap, Math.min(value, screen - card - gap)));
  return {
    x: fit(at.x, card.width, screen.width),
    y: fit(at.y, card.height, screen.height),
  };
}

/** Left edge for a card beside `panel`: on its right where that fits, else on its left. */
export function nextTo(
  panel: { x: number; w: number },
  card: number,
  screen: number,
  gap = 8,
) {
  const right = panel.x + panel.w + gap;
  return right + card + gap <= screen ? right : panel.x - card - gap;
}

const HANDLE = "[data-card-handle]";
const CONTROLS = "button, a, input, select, textarea";

/** Lets the card be picked up by its head. `place` is where it was left, if anywhere. */
export function useCardDrag(
  card: Ref<HTMLElement | null>,
  place: Ref<Point | undefined>,
) {
  const live = shallowRef<Point | null>(null);
  let grip: Point | null = null;
  let start: Point | null = null;

  const onHandle = (e: Event) => {
    const target = e.target as Element;
    return !!target.closest(HANDLE) && !target.closest(CONTROLS);
  };

  function down(e: PointerEvent) {
    if (e.button !== 0 || !card.value || !onHandle(e)) return;
    const box = card.value.getBoundingClientRect();
    grip = { x: e.clientX - box.x, y: e.clientY - box.y };
    start = { x: e.clientX, y: e.clientY };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    e.preventDefault();
  }

  function move(e: PointerEvent) {
    if (!grip || !start || !card.value) return;
    // A shaky click is not a drag.
    if (!live.value && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4)
      return;
    live.value = clampToScreen(
      { x: e.clientX - grip.x, y: e.clientY - grip.y },
      { width: card.value.offsetWidth, height: card.value.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight },
    );
  }

  function up() {
    if (live.value) place.value = live.value;
    stop();
  }

  function stop() {
    grip = start = live.value = null;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", stop);
    window.removeEventListener("blur", stop);
  }
  onUnmounted(stop);

  return {
    dragging: computed(() => live.value !== null),
    position: computed(() => live.value ?? place.value),
    down,
    reset(e: Event) {
      if (onHandle(e)) place.value = undefined;
    },
  };
}

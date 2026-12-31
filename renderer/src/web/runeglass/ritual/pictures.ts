import type { RitualPicture } from "@ipc/types";
import { Host } from "@/web/background/IPC";
import {
  findWatchable,
  itemKey,
  lookAlikes,
  type Watchable,
  type WatchedItem,
} from "./watch-list";

/** Pixels to an inventory cell, the same as in the reader. */
const CELL = 28;
const AT_ONCE = 6;

const loaded = new Map<string, Promise<string>>();

function toBase64(bytes: Uint8ClampedArray) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(text);
}

async function fetchPixels({ icon, w, h }: Watchable): Promise<string> {
  const response = await Host.proxy(icon.replace("https://", ""), {
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${response.status} from ${icon}`);
  const bitmap = await createImageBitmap(await response.blob(), {
    resizeWidth: w * CELL,
    resizeHeight: h * CELL,
    resizeQuality: "high",
  });
  const canvas = new OffscreenCanvas(w * CELL, h * CELL);
  const context = canvas.getContext("2d")!;
  context.drawImage(bitmap, 0, 0);
  return toBase64(context.getImageData(0, 0, w * CELL, h * CELL).data);
}

async function pixels(item: Watchable): Promise<string | undefined> {
  const key = `${item.icon} ${item.w}x${item.h}`;
  if (!loaded.has(key)) loaded.set(key, fetchPixels(item));
  try {
    return await loaded.get(key);
  } catch (e) {
    loaded.delete(key);
    console.warn("[ritual alert] no picture", item.name, e);
    return undefined;
  }
}

export interface PictureList {
  pictures: RitualPicture[];
  /** What each picture shows */
  items: Watchable[];
  /** Some could not be downloaded, so it is worth trying again later. */
  incomplete: boolean;
}

/**
 * Pictures of the watched items and of everything that looks like them. Without the look-alikes an
 * omen with a cyan glow would pass for the one with a blue glow.
 */
export async function gatherPictures(
  watched: WatchedItem[],
): Promise<PictureList> {
  const wanted = watched.flatMap((item) => findWatchable(item) ?? []);
  const all = new Map(wanted.map((item) => [itemKey(item), item]));
  for (const item of wanted) {
    for (const other of lookAlikes(item)) {
      if (!all.has(itemKey(other))) all.set(itemKey(other), other);
    }
  }

  const waiting = [...all.values()];
  const kinds = [...new Set(waiting.map((item) => item.kind))];
  const found: Array<{ item: Watchable; picture: RitualPicture }> = [];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let item = waiting.shift(); item; item = waiting.shift()) {
        const rgba = await pixels(item);
        if (!rgba) continue;
        const picture = {
          w: item.w,
          h: item.h,
          watched: wanted.includes(item),
          family: kinds.indexOf(item.kind),
          rgba,
        };
        found.push({ item, picture });
      }
    }),
  );
  return {
    pictures: found.map(({ picture }) => picture),
    items: found.map(({ item }) => item),
    incomplete: found.length < all.size,
  };
}

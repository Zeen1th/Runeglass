# Runeglass Overlay Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn Exiled Exchange 2 into our own app that also prices the Runeshape Combinations panel from one screenshot per key press.

**Architecture:** The Electron main process captures the game window and hands the pixels to a small Rust program that runs Windows' text recognition. Lines go to the Vue renderer, where pure functions find the panel, ask for one enlarged re-read of that area, match names, price them and draw labels in a click-through layer.

**Tech Stack:** EE2 1.0.104 (Electron 40, Vue 3.2, Vitest), Rust with the `windows` crate, Vite.

**Spec:** `docs/superpowers/specs/2026-12-22-runeglass-overlay-design.md`

## Global Constraints

- No game memory access, injected code or game file changes. The F6 action sends **no** input events; EE2's
  `keyToggle(..., "up")` loop in `Shortcuts.register` must not run for it.
- One capture per key press. Nothing saved to disk except prices and settings.
- Unreadable or ambiguous → `?`. Read but no market price → `—`. Never guess.
- Scan under 500 ms at 2560×1440. Reader timeout 2000 ms, then restart it.
- Default hotkey `F6`. Labels expire after 20 s. Stale notice after 2 h. Empty-result message lasts 2 s.
- Never change EE2's `configVersion`; upstream owns that number.
- New code lives in `reader/`, `main/src/runeglass/`, `renderer/src/web/runeglass/`, `renderer/specs/runeglass/`.
- EE2's MIT licence and copyright notice ship with the app. No AI attribution in commits.
- Third-party sample captures stay outside git, in the scratchpad.

## Review Focus

1. Two rewards with near-identical names ("Greater"/"Lesser" runes, "Level 18"/"Level 19") → never swapped; `?` if unclear. (Task 3)
2. F6 pressed twice quickly, or while a scan runs → one scan, no stale labels. (Task 5)
3. First F6 before prices have loaded, or offline → saved prices or a clear message, never blank. (Tasks 4, 5)
4. Rewards on screen that are not in the panel (stash labels, chat, tooltips) → not treated as a panel. (Task 3)
5. Windows without the English recognition pack, or a missing reader program → a message saying what to do. (Tasks 2, 5)

---

### Task 1: Project base

**Files:** whole EE2 tree at the project root; `.gitignore`.

- [ ] `git init`, add remote `upstream` = `https://github.com/Kvan7/Exiled-Exchange-2`, branch `main` from `upstream/master`, full history.
- [ ] Commit the spec and plan.
- [ ] `npm ci` in `renderer` and `main`; `npm run make-index-files` if the script exists.
- [ ] Baseline: `npx vitest run` in `renderer`; record passes and failures before any change.

### Task 2: Reader program

**Files:** Create `reader/Cargo.toml`, `reader/src/main.rs`, `reader/src/image.rs`, `reader/build.rs`; `main/src/runeglass/ReaderProcess.ts`.

**Interfaces — stdin (little endian u32):** `op, id, width, height, x, y, w, h, scale`, followed by `width*height*4` BGRA bytes when `op=1` (new frame). `op=2` re-reads a region of the kept frame. `scale` is 1–4.
**stdout:** one JSON object per line: `{"id":n,"ms":n,"lines":[{"text":s,"x":n,"y":n,"w":n,"h":n}]}` in frame pixels, or `{"id":n,"error":"no-english"|"bad-request"|s}`.
**Produces:** `class ReaderProcess { read(frame:{width,height,data:Buffer}, scale:number): Promise<ReaderLine[]>; reread(rect, scale): Promise<ReaderLine[]>; dispose() }`, rejecting with `ReaderError{code:"timeout"|"missing"|"no-english"|"crashed"}`.

- [ ] Rust unit tests: `gray_stretch` maps darkest/brightest to 0/255; `crop_scale` returns `w*scale × h*scale`; out-of-bounds region gives an error; a frame over 16384 px per side is refused.
- [ ] Implement; build release with a static runtime.
- [ ] `reader/test-reader.mjs`: send the user's screenshot, expect all 8 reward names and a region re-read under 200 ms; send garbage, expect an error rather than a hang.
- [ ] Commit.

### Task 3: Find and match

**Files:** Create `renderer/src/web/runeglass/{types,normalize,catalog,match,panel}.ts`; tests in `renderer/specs/runeglass/`.

**Produces:**
```ts
type Reward =
  | { kind: "item"; name: string; quantity: number }
  | { kind: "unique"; group: UniqueGroup; quantity: number }
  | { kind: "unpriced"; name: string; quantity: number }
  | { kind: "unknown"; text: string };
parseLine(text: string): { quantity: number | null; name: string };
matchReward(text: string, catalog: Catalog): Reward;
findPanel(lines: OcrLine[], catalog: Catalog): Rect | null;
```

- [ ] Tests, exact cases: `"IOX Divine Orb"` → 10; `"•X lx The Greatwolfs Rune of Willpower"` → 1 and the right name; `"3x Greater Chaos Orb"` → 3; `"Skill Level 20: Skyfall"` → name `Skyfall`, unpriced; `"Unique Two Hand Mace"` → unique group; `"Uncut Skill Gem (Level 19)"` never matches Level 18; `"Greater Vision Rune"` never matches `Lesser Vision Rune`; `"2x Orb of Annulnunt"` → Orb of Annulment; garbage → unknown; `"?x Divine Orb"` → unknown.
- [ ] Panel tests: user's lines → a rect holding all 8; one lone reward → null; three rewards scattered with different right edges → null; empty → null.
- [ ] Implement with `fastest-levenshtein`: accept distance ≤ 15% of length (min 1), and the runner-up must be at least 2 edits further unless the match is exact. Digits and tier words (`Lesser|Greater|Perfect|Ancient`) must agree exactly.
- [ ] Commit.

### Task 4: Prices

**Files:** Create `renderer/src/web/runeglass/{unique-estimate,market}.ts`, `main/src/runeglass/MarketStore.ts`; modify `renderer/src/web/background/Prices.ts` (expose raw feed), `ipc/types.ts`, `main/src/server.ts` (skip `/runeglass`).

**Produces:**
```ts
interface MarketSnapshot { league: string; fetchedAt: number; exaltedPerDivine: number; chaosPerDivine: number;
  prices: Record<string, number>; uniques: UniqueListing[] }   // values in divines
estimateUnique(group, listings): { typical: number; best: number | null } | null;
priceReward(reward, snapshot): PricedReward;
rankBest(rows: PricedReward[]): number | null;                 // index, by typical value
```

- [ ] Estimate tests: corrupted ignored; cheapest variant used; weighted median; best needs ≥ 10 listings; empty group → null.
- [ ] Price tests: quantity multiplies; unpriced → `—`; best ignores `—`, `?` and the "up to" value; fewer than 2 priced rows → no star.
- [ ] Market tests with a mocked fetch: feed fails → poe.ninja used; everything fails → saved snapshot used; snapshot from another league is not used.
- [ ] Implement, commit.

### Task 5: Scan flow and labels

**Files:** Create `main/src/runeglass/PanelScanner.ts`, `renderer/src/web/runeglass/{WidgetPanelPrices.vue,settings-panel-prices.vue,useScan.ts,widget.ts}`; modify `Shortcuts.ts`, `ipc/types.ts`, `Config.ts`, `widget-registry.ts`, `SettingsWindow.vue`, `OverlayWindow.ts`, English text file.

- [ ] Load `impeccable` and follow it before writing any label or settings markup.
- [ ] Events: `MAIN->CLIENT::panel-lines {scanId, pass:1|2, width, height, lines}`, `CLIENT->MAIN::panel-reread {scanId, rect}`, `MAIN->CLIENT::panel-error {scanId, code}`, `MAIN->CLIENT::panel-dismiss`.
- [ ] `useScan` tests: old `scanId` replies ignored; dismiss during a scan cancels it; labels expire at 20 s; missing prices → message; errors → message.
- [ ] Shortcut `panel-scan` branches **before** the key-up loop. Dismiss on click, wheel, Esc and game blur.
- [ ] Label positions are fractions of the captured window, so Windows scaling cancels out. Right of the panel, or left when under 220 px remain.
- [ ] Add the widget to existing settings when missing, without touching `configVersion`.
- [ ] Commit.

### Task 6: Own identity

**Files:** `main/package.json`, `main/electron-builder.yml`, `AppUpdater.ts`, `AppTray.ts`, `OverlayWindow.ts`, `about.vue`, `index.html`, icons, `main/src/runeglass/importSettings.ts`, `reader/build.rs`.

- [ ] Own name, app ID, icon, version details; reader has matching file details.
- [ ] Updater never contacts a server. Settings copied once from EE2, original only read. Test: existing Runeglass settings are never overwritten.
- [ ] Warn when `Exiled Exchange 2.exe` is running.
- [ ] Commit.

### Task 7: Prove it

- [ ] Accuracy run over the user's screenshot and all sample captures with the real matcher. No wrong name shown as certain; list every `?`.
- [ ] Stand-in window titled `Path of Exile 2` showing a screenshot; run the app against it; screenshot and check alignment and look.
- [ ] Time a full scan at 2560×1440: under 500 ms.
- [ ] EE2's tests: same result as the baseline.
- [ ] Package; launch the packaged app; confirm the reader is found.
- [ ] Hand over for the in-game check.

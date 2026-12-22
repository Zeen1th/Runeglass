# Runeglass: a Path of Exile 2 overlay that can also price what is on screen

"Runeglass" is a working name. Rename it freely before the first build.

Items marked **(my call)** were not discussed with you. Change any of them.

## Why

Exiled Exchange 2 (EE2) prices items in the inventory and stash, because the game
copies those items' text when asked. Rewards in panels such as **Runeshape
Combinations** are only drawn on screen, so EE2 cannot price them. In the middle of a
run you have to guess, or leave the game to look prices up.

## What success looks like

- With the panel open, one key press shows a price beside every reward in under half a second.
- The best pick is obvious at a glance.
- Everything you use EE2 for today still works, in the same single app.
- A wrong price is never shown as if it were certain.

## Goals for version 1

1. One app that replaces EE2, built from its official code.
2. Prices on the Runeshape Combinations panel.
3. Its own name, icon and settings, with your EE2 settings copied across on first start.

## Not in version 1

- Other panels (Ritual, vendors, and so on). The reader is built so they can be added.
- Advice on which runes are dangerous or worth carrying forward.
- Game languages other than English for the panel reader.
- Linux and macOS.
- Publishing a public release.

## Must never happen

- **No contact with the game's insides.** No reading or writing its memory, no changing its
  files, no injected code. The panel reader sends the game no key presses or clicks.
- **No constant screen watching.** It takes one picture per key press.
- **No recording of input.** To know when to hide prices, it notices clicks, scrolling and Esc through the
  same listener EE2 already uses. Nothing is stored.
- **No pictures leave the PC or are saved**, unless you turn on troubleshooting.
- **No guessing** when text is unreadable.

EE2's existing item check does send the game a copy shortcut when you press its hotkey.
That stays exactly as it is today.

GGG has no ruling that we could find on screen reading, so zero risk cannot be promised.

## Approaches considered

| Approach | Gain | Cost |
| --- | --- | --- |
| **Official EE2 code plus our own reader (you picked this)** | Keeps every current feature; EE2's patch updates can be merged in | Some merges need fixing by hand |
| Existing Expedition fork | Already prices this panel | Manual scan area, no handling found for random uniques, relies on a second personal project |
| From scratch | Full control | Rebuilds about 43,000 working lines first |

EE2 is MIT licensed, so its licence and copyright notice stay in the app. EE2 does not accept
AI-written code, so nothing here is offered back to it.

## What you will see

Press **F6** with the panel open **(my call; can be changed in settings)**. F5 and F9 are already
used by EE2's defaults.

```
[runes]   The Greatwolf's Rune of Willpower │ ★ 8.0 ex
[runes]       The Greatwolf's Rune of Claws │   6.3 ex
[runes]                        Unique Sword │  ~1 ex   up to 2,092
[runes]               Unique Two Hand Mace  │  ~1 ex   up to 217
```

| Shown | Meaning |
| --- | --- |
| `8.0 ex` | Market price, multiplied by the quantity (`3x` counts as three) |
| `~1 ex   up to 217` | Random reward: the typical value, then the best one on the market in small dim text |
| `—` | Read correctly, but has no market price (many skill rewards are like this) |
| `?` | Could not be read with confidence |
| `★` and a highlight | Best pick, ranked by typical value |

- Prices sit just outside the panel's right edge, level with each row. If there is no room there,
  they go on the left edge.
- Large values switch to divines, following EE2's existing currency setting.
- If prices are over two hours old, a small line says how old they are.
- If no panel is found, a short message says so and disappears after two seconds.
- Prices disappear on: F6 again, Esc, a mouse click, scrolling, leaving the game, or after 20 seconds.
  They must go on scroll because they would then sit beside the wrong rows. Press F6 to scan again.

### Random uniques

The game does not say which uniques "Unique Sword" can give, and no published list was found. So the
number is an estimate from every unique of that type on the market:

- "Sword" covers one-hand and two-hand swords, because the reward does not say which.
- Ignore corrupted copies. For uniques with several versions, use the cheapest.
- **Typical** is the middle value, counting each unique by how many are listed, so common ones weigh more.
- **Up to** is the dearest one with at least 10 listings. It may not be obtainable from this reward,
  which is why it is dim and never affects the ranking.

Measured on 22 December 2026 in Conquerors of Wraeclast: typical was about 1 ex for every unique weapon
type in your screenshot. Both runes were worth more (8.0 and 6.3 ex).

Broad rewards such as "Rare Unique Item" and "5x Random Currency" show `—`, because any number would be
made up.

## How it works

```
F6 → picture of the game window → find the rows → read them → match names → look up prices → draw
```

Each part has one job and can be tested alone.

1. **Capture.** Hide our overlay for that moment so it cannot read its own prices, then take one picture
   of the game window with EE2's existing capture function.
2. **Reader.** A small separate Windows program that uses the text recognition built into Windows. If it
   crashes or hangs, the overlay carries on and restarts it. It gives up after two seconds.
3. **Panel finder.** Finds rows by their pattern: at least two known rewards, right-aligned in one column.
   It must not rely on the title, because the decorative font reads badly ("Ruweshape Combimti0h6").
   After finding the area it reads it again, enlarged, for accuracy.
4. **Name matcher.** Removes the quantity and prefixes such as "Skill:" and "Skill Level 20:", then
   compares with known item names. Small misreadings are allowed, but if two names are nearly as close, the
   answer is `?`. Numbers in a name ("Level 19") must match exactly. Quantities misread as letters
   ("IOx" for 10x) are repaired; if the quantity is still unclear, the row is `?`.
5. **Price lookup.** Uses the price feed EE2 already loads, plus three poe.ninja requests for unique
   weapons, armour and accessories, which supply the listing counts. Refreshes about every 31 minutes,
   only while in use. The last good prices are saved to disk and used if the internet or a site fails. If
   EE2's feed is down, it falls back to poe.ninja.
6. **Display.** A new overlay layer that lets clicks pass through to the game.

Panels are described by a small definition (how rows look, which names are valid), so Ritual can be added
later without changing the other parts.

### Changes to EE2 itself

- Own app name, app ID, icon, version details and settings folder, so it never overwrites EE2's.
- **EE2's automatic updater is removed.** Otherwise it could replace this app with official EE2.
- First start copies `%APPDATA%\exiled-exchange-2\apt-data\config.json`. The original is only read.
- If EE2 is running, it says to close it, since both use the same hotkeys.
- New code goes in its own folders, with as few edits to EE2's files as possible, so updates merge cleanly.

## Look

A design skill is used before any interface is built. The price labels should look at home beside the
game's parchment and stay readable over bright effects. Text is checked for contrast, and colour is never the
only signal (hence the star). The app gets a real icon and complete file details.

## Your setup

Borderless, 2560×1440, Windows scaling 125%, English client. Windows scaling must be handled so labels line up.
Reading must also work at 1080p. Exclusive fullscreen is not supported, as with EE2.

## Evidence so far

Tests used Windows' built-in reader. Name matching was a rough script, not final code.

| Test | Result |
| --- | --- |
| Your screenshot | 8 of 8 rewards read |
| Eight sample captures from 2560-wide screens | All 69 rows matched a known name (matches not hand-checked) |
| Four captures at 3840 wide | All 38 rows matched (same caveat) |
| 1920 and 1280 wide | Most matched; misses were mainly skill prefixes, plus some real misreadings at small sizes |
| Your crop placed in a made-up 2560×1440 frame | Rewards read in 0.16 s |
| Known rewards with an exact market price | 181 of 260; most of the rest are random uniques or skills |

**Not proven yet:** a real full-screen capture from your game, the final alignment over the live
panel, and whether F6 is free in your game settings. Another tool's notes also mention a guaranteed bonus reward
on this panel; if it appears, it is priced but left out of the ranking.

## How it will be tested

- Automatic tests for quantities, prefixes, near-identical names, unique estimates, stale prices and outages.
- Your screenshot as a permanent test, plus the sample captures. Their licences are checked before any are
  stored in the project.
- EE2's own tests must still pass.
- A stand-in game window showing a screenshot, to check alignment at 100%, 125% and 150% scaling.
- **A final check by you in game**, with the panel open. This cannot be done without you.

Version 1 is accepted when: every reward in your screenshot is right, no test capture shows a wrong price as
certain, a scan takes under 0.5 seconds on your PC, and stash price checking works as before.

## Left to the builder

- Language and packaging of the reader program. It must need no extra installs and no administrator rights.
- Exact matching thresholds, set using the sample captures.
- Label sizes, colours and icon, within the section above.

## Where it lives

This folder becomes the project, with EE2's history kept so its updates can be merged. Everything stays local;
nothing is pushed or published unless you ask.

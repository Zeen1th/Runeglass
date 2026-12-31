# Runeglass

A price overlay for Path of Exile 2. It is Exiled Exchange 2 plus one thing it lacks: prices for
rewards that are only drawn on screen, such as the Runeshape Combinations panel.

Point at a row of the panel and press **Ctrl + D**, as for any item. The same price card opens beside
the panel. Skill gems are searched for at the level the row names. A random unique shows what one is
usually worth and the best it could be.

To see every row at once, press **F6** with the panel open. Prices appear beside each row and hide when you press F6 again,
click, scroll, press Esc, leave the game, or after 20 seconds.

| Label | Meaning |
| --- | --- |
| Gold with a star | Best pick by market price |
| `~1 up to 223` | Random unique: what one is usually worth, then the best one it could be |
| `—` | No market price |
| `?` | Could not be read clearly |

The picture beside each price is the item it belongs to. For a random unique that is the one with the
usual price, then the best one.

## Price check

Ctrl + D over an item shows a small card beside it: its picture, name and the price of one. For a stack,
the small text beside the price says how many you have and what they are worth together. `~` marks an
estimate, the middle of the ten cheapest offers.

Below are the item's stats and the offers, both open. Click a heading to fold it away; it stays that
way for the next item. The search starts from totals, such as DPS or all resistances together. Tick any
other stat that matters, then press Search.

- The number beside a stat is the least a match must have, by default up to 10% under the item's roll
  (Settings > Price check) and never under its tier. `≤` marks the few stats that are better low.
- A rolled stat and a desecrated, crafted or fractured one are separate rows, each with its slot and tier:
  144% from one prefix and 21% from a desecrated one is not the same item as a single 165%. Two rolled
  ones share a row, `103 prefix T1 + 41 prefix T1`, since the trade site cannot tell those apart.
- Uniques that drop with different stats, such as Darkness Enthroned, search with the stats marked
  *variant* ticked. Those set the price, and the original leaves them unticked when there are more than
  three stats.
- **Hidden** holds runes and anointments, which a buyer can swap, and the socket and quality filters.
- **Base item**, on items worth crafting on, searches the same base and keeps fractured and desecrated
  stats apart.

What is searched for is Exiled Exchange 2's own work and is left as it is. Runeglass only adds unticked
rows for the damage and defence stats that the totals are made of.

The graph shows the last seven days and whether the price went up or down, in the currency the price is
shown in. Point at it to read a day. Rares have none, since no two are alike.

Drag the card by its picture or name to move it. It stays there for later items on that side of the
screen. Double-click the same spot to put it back beside the item.

The league follows the newest one. A league picked by hand stays until the next one starts.

**+** adds the item to a running total at the bottom of the card. It stays while you check other
items. Click a picture in it to take that item out.

Exiled Exchange 2's other tools are hidden until Settings > General > Show extra tools is on.

## Ritual alert

Settings > Ritual alert watches the Favours window of rituals for items you choose. It is off until you
switch it on, and starts with Headhunter, Mageblood and Omen of Sinistral Erasure. Any unique or omen can
be added by name.

When one of them is offered, also after a reroll, it gets a gold frame, its price is shown beside the
window and a soft bell sounds once. A dashed frame with "Maybe" means a similar item fits nearly as well.

The suggested items are ones poe2wiki.net lists as ritual rewards or as uniques that drop anywhere.

## Installing it

Run `Runeglass-Setup-<version>.exe`. It needs no administrator rights and works on Windows 10 and 11.
Remove it from Windows' list of installed apps.

- The file is not signed, so Windows may say it is from an unknown publisher. "More info" then "Run
  anyway" continues.
- Reading the panel needs Windows' English (United States) language. The app says so if it is missing.
- Close Exiled Exchange 2 first, since both answer the same keys.
- Settings > General > Start with Windows is off until you switch it on.

### Updating

Runeglass looks for a newer version when it starts and every 16 hours, and says so on the price card.
Open Settings > About and press **Update to**; it downloads while you play, then **Restart and update**
installs it. Nothing is downloaded before you ask. Settings are kept. The portable file cannot replace
itself, so there the button opens the download page.

Versions up to 0.4.0 cannot do this yet. Install 0.5.0 or newer over them once.

While working on it, double-click `Run Runeglass.bat` to start the newest build without installing it. It closes a copy
that is already open.

## What it does to the game

It reads no game memory and changes no game files. F6 takes one picture of the game window, as a
screenshot tool would, reads the text with Windows' own text recognition and sends no input. Pictures
stay in memory and are never saved or sent.

The ritual alert does the same about once a second while the game is in front, and compares the picture
with the items' own pictures. It takes none while it is switched off, and it never presses anything.

Ctrl + D works as in Exiled Exchange 2, which presses the game's own copy-item keys for you. When the
game has no item to copy, it takes one picture as F6 does and reads the row at the mouse.

## Building

Needs Node 22, Rust with the MSVC tools, and Windows' English (United States) language pack.

    cd reader   && cargo build --release
    cd renderer && npx npm@11 ci && npx vite build
    cd main     && npm ci && npm run build && npx electron-builder build --win

The finished files are in `main/dist/v<version>`. The installer's look is in `main/build/installer`.

### Releasing

Installed copies read `latest.yml` from the newest release of the GitHub repository. Raise the version in
`main/package.json`, build, and attach the setup, its `.blockmap`, the portable file and `latest.yml` to a
release tagged `runeglass-v<version>`. Without `latest.yml` nobody can update.

Tests: `npx vitest run` in `renderer`, `cargo test` in `reader`.

## Taking in a new Exiled Exchange 2 release

    git fetch upstream && git merge upstream/master
    cd renderer && node tools/item-art.mjs

The second line finds pictures for items that Exiled Exchange 2 has none for. They come from the
[RePoE](https://repoe-fork.github.io/) project's site.

Keep `filters/` and `trade/pathofexile-trade.ts` in `renderer/src/web/price-check` as they come. The one
addition to the search is `explainTotals`, and `shown-stats.test.ts` checks that it changes nothing.

New code lives in `reader/`, `main/src/runeglass/` and `renderer/src/web/runeglass/`, so conflicts
should be limited to small edits elsewhere.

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

Below are the item's own stats and the offers, both open. Click a heading to fold it away; it stays that
way for the next item. The search looks for every stat of the item, on the same base:

- The number beside a stat is the least a match must have, by default up to 10% under the item's roll
  (Settings > Price check) and never under its tier. `≤` marks the few stats that are better low.
- Asking for every stat can find nothing. Untick those that do not matter, then press Search.
- **Any source**, beside the item level, finds a stat whether it was rolled, crafted, desecrated or
  fractured. Switched off, it has to come from the same place as on the item. The choice is remembered.
- **Hidden** holds runes and anointments, which a buyer can swap, and the socket and quality filters.
- **Pseudo** goes back to totals, such as DPS or all resistances together.

The graph shows the last seven days and whether the price went up or down, in the currency the price is
shown in. Point at it to read a day. Rares have none, since no two are alike.

Drag the card by its picture or name to move it. It stays there for later items on that side of the
screen. Double-click the same spot to put it back beside the item.

The league follows the newest one. A league picked by hand stays until the next one starts.

**+** adds the item to a running total at the bottom of the card. It stays while you check other
items. Click a picture in it to take that item out.

Exiled Exchange 2's other tools are hidden until Settings > General > Show extra tools is on.

## Installing it

Run `Runeglass-Setup-<version>.exe`. It needs no administrator rights and works on Windows 10 and 11.
To update, run a newer one: settings are kept. Remove it from Windows' list of installed apps.

- The file is not signed, so Windows may say it is from an unknown publisher. "More info" then "Run
  anyway" continues.
- Reading the panel needs Windows' English (United States) language. The app says so if it is missing.
- Close Exiled Exchange 2 first, since both answer the same keys.
- Settings > General > Start with Windows is off until you switch it on.

While working on it, double-click `Run Runeglass.bat` to start the newest build without installing it. It closes a copy
that is already open.

## What it does to the game

It reads no game memory and changes no game files. F6 takes one picture of the game window, as a
screenshot tool would, reads the text with Windows' own text recognition and sends no input. Pictures
stay in memory and are never saved or sent.

Ctrl + D works as in Exiled Exchange 2, which presses the game's own copy-item keys for you. When the
game has no item to copy, it takes one picture as F6 does and reads the row at the mouse.

## Building

Needs Node 22, Rust with the MSVC tools, and Windows' English (United States) language pack.

    cd reader   && cargo build --release
    cd renderer && npx npm@11 ci && npx vite build
    cd main     && npm ci && npm run build && npx electron-builder build --win

The finished files are in `main/dist/v<version>`. The installer's look is in `main/build/installer`.

Tests: `npx vitest run` in `renderer`, `cargo test` in `reader`.

## Taking in a new Exiled Exchange 2 release

    git fetch upstream && git merge upstream/master

New code lives in `reader/`, `main/src/runeglass/` and `renderer/src/web/runeglass/`, so conflicts
should be limited to small edits elsewhere.

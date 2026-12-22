# Runeglass

A price overlay for Path of Exile 2. It is Exiled Exchange 2 plus one thing it lacks: prices for
rewards that are only drawn on screen, such as the Runeshape Combinations panel.

Press **F6** with the panel open. Prices appear beside each row and hide when you press F6 again,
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

Ctrl + D over an item shows a small card beside it: its picture, name and one price. `~` marks an
estimate, the middle of the ten cheapest offers. The offers are open below it; click the stats row to
change what is searched for.

The graph shows the last seven days and whether the price went up or down, in the currency the price is
shown in. Point at it to read a day. Rares have none, since no two are alike.

Drag the card by its picture or name to move it. It stays there for later items on that side of the
screen. Double-click the same spot to put it back beside the item.

The league follows the newest one. A league picked by hand stays until the next one starts.

**+** adds the item to a running total at the bottom of the card. It stays while you check other
items. Click a picture in it to take that item out.

Exiled Exchange 2's other tools are hidden until Settings > General > Show extra tools is on.

## Starting it

Double-click `Run Runeglass.bat` to start the newest build without installing it. It closes a copy
that is already open.

## What it does to the game

Nothing. F6 takes one picture of the game window, as a screenshot tool would, and reads the text with
Windows' own text recognition. It sends no input, reads no game memory and changes no game files.
Pictures stay in memory and are never saved or sent. Item price checks work as they do in Exiled
Exchange 2, which presses the game's own copy-item keys for you.

## Building

Needs Node 22, Rust with the MSVC tools, and Windows' English (United States) language pack.

    cd reader   && cargo build --release
    cd renderer && npx npm@11 ci && npx vite build
    cd main     && npm ci && npm run build && npx electron-builder build --win

Tests: `npx vitest run` in `renderer`, `cargo test` in `reader`.

## Taking in a new Exiled Exchange 2 release

    git fetch upstream && git merge upstream/master

New code lives in `reader/`, `main/src/runeglass/` and `renderer/src/web/runeglass/`, so conflicts
should be limited to small edits elsewhere.

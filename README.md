# <img src="main/build/icons/64x64.png" width="40" align="center" alt=""> Runeglass

A small price overlay for Path of Exile 2. Point at an item, press **Ctrl + D**, and see what it is
worth.

**[Download for Windows](https://github.com/Zeen1th/Runeglass/releases/latest)**

![A rare greatsword and a stack of Chaos Orbs, each on its own price card](docs/reference-images/runeglass.png)

*Example cards. The offers in the picture are test data.*

## What it does

- **Prices the Runeshape Combinations panel**, not only items in your inventory or stash. Point at a
  row and press Ctrl + D, or press F6 to price every row at once.
- **Searches by what matters**, such as DPS or total resistances, exactly as Exiled Exchange 2 does. Tick
  any other stat to narrow it down.
- Shows what a stat is made of: its prefixes and suffixes, their tiers, and which part is desecrated,
  crafted or fractured.
- Shows the price of one item first, then the whole stack, and the last seven days as a graph.
- Adds items up in a running total, and follows the newest league.
- Updates from its own settings, when you ask it to.

## Installing

1. Close Exiled Exchange 2 if you use it. Both answer the same keys.
2. Download and run `Runeglass-Setup`. It needs no administrator rights.
3. The file is not signed, so Windows may warn about an unknown publisher. Choose **More info**, then
   **Run anyway**.

Works on Windows 10 and 11. Reading the Runeshape panel needs Windows' English (United States)
language.

## What it does to the game

It reads no game memory and changes no game files. See [RUNEGLASS.md](RUNEGLASS.md) for exactly how it
works, every feature, and how to build it.

## Credits

Runeglass is an unofficial fork of [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) by
Kvan7, which is based on [Awakened PoE Trade](https://github.com/SnosMe/awakened-poe-trade) by
Alexander Drozdov. Nearly everything beneath the new card is their work. Please do not report Runeglass
problems to them.

Released under the [MIT License](LICENSE). Not affiliated with or endorsed by Grinding Gear Games.

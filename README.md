# DragonCraft

A dragon-keeper game you play in your browser. Create a male or female keeper, design your first dragon, then build your island, raise, train, breed and battle dragons.

## How to play

Double-click `index.html` to open it in Chrome, Safari, Edge or Firefox. You don't need to install anything. Progress saves automatically in that browser.

If you'd rather run it from a local server:

```bash
python3 .claude/devserver.py
```

Then open http://localhost:8765.

## What's in the game

- **Keeper**: male or female, with skin tone, hair, eyes, outfit, beard and scar options.
- **Dragon design**: 8 elements, colors, body shape, horns, markings and frills. Summon more designs at the Ritual Altar.
- **Breeding**: pair a male and a female adult. Mixing elements gives 36 species (Steam Wyrm, Aurora, Eclipse…). Offspring inherit traits from both parents and can mutate.
- **Search**: send expeditions to 8 regions to find wild eggs, tame wild dragons and gather loot.
- **Raise**: feed and pet hatchlings until they grow into juveniles and then adults.
- **Train and upgrade**: train 5 stats, level up, and empower adults with crystals.
- **Island**: place and upgrade 16 building types, clear trees and rocks for wood and stone, and expand onto new land.
- **Arena**: turn-based battles where you see your rival's next move and counter it. Guard goes first and counters claws, every element's breath has its own effect (burn, chill, shock, drench, stoneskin, regrowth, terror, radiance), and lopsided element matchups matter (claws ignore elements, so they beat a rival that resists your breath). Winning makes a dragon permanently stronger in the stat it relied on; losing leaves it injured for 20 minutes.

Every dragon is drawn from its genes with layered scales, membrane wings, muscle shading, glowing eyes and breath effects, so no two look the same.

## Code layout

`js/dragonArt.js` (dragon renderer) · `js/island.js` (isometric island) · `js/game.js` (rules and save) · `js/genetics.js` · `js/battle.js` · `js/ui.js` (screens) · `js/data.js` (balance tables)

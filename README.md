# survival-game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/hhsan666/survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/hhsan666/survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Gloamfen** is an original survival game for desktop browsers, played with keyboard and mouse. Tamsin, a peat-cutter, and Pip, her crow, are stranded on a haunted fen. By day she cuts reed and peat, chops willow, spears eels and builds a camp; by night the Gloamhounds hunt in packs, Mirewisps drink her warmth over the pools, and from the third night a Reedstalker walks out of the reeds.

- **Day and night**: a 4-minute day with dawn, dusk and night; the sky, the light and what is safe change with it. Night is dark except where a fire, a lantern or a torch cuts it back.
- **Body**: health, hunger, warmth and stamina, each shown with the rate it is moving at (rain, wading, firelight, running).
- **Satchel**: 10 slots; 30 things to gather, craft and build (12 materials, 10 crafted goods, 8 builds).
- **Gather → craft → answer a danger**: willow, reeds, peat, stone, flint, resin, berries, eels, caps and clay become fires, palisades, stake walls, snares, a drying rack, lantern poles, a brazier, a reed hut, torches, spears, cloaks and meals.
- **Hunters with readable states**: Gloamhound PROWL › STALK › CHARGE › LUNGE › GNAW › FLEE (a lone hound fears firelight; a pack of three charges through it), Bramblehog GRAZE › ALERT › CHARGE › STUNNED, Mirewisp DRIFT › LURE › DRAIN › SCATTER, Reedstalker STALK › RAKE › STRIKE › RECOIL › FADE, and the peat leeches in every pool after dark.
- **Dusk choice**: three ways to spend the last light, each with a cost and its odds (shore up the walls, a last forage with a 60% chance of one more hound, or banking the fire high at the price of more wisps).
- **Why you fell**: the results card shows health, hunger and warmth over the run with its events, the cause in numbers, two fixes, a replay of the final seconds at half speed, and a keepsake to carry into the next run.
- **Progress**: 16 camps over four seasons (Thaw, Long Light, Rotfall, Rime), each with its own goal and stars, the Endless Fen, keepsakes and records, all in the Field Journal.

Controls: A/D move · Shift run · Space jump · E gather or swing · Q eat · F stoke the fire or refill a lantern with resin · B build · C craft · J journal · hold R to rest by the fire · 1–0 or the mouse wheel choose a satchel slot · click works for every button and card.

Everything (art, sound, names and code) is made for this game: the art is drawn on a canvas by code, the sounds are synthesised with Web Audio, and there is no library and no network request.

## Run it

```sh
node serve.ts            # then open http://localhost:8080 in desktop Chrome
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # the hand-in: game/, screenshots/ and dossier.json
```

The source is split by job: `game/src/sim/` holds the rules (clock, vitals, world, structures, creatures, the night director, campaign) with no browser code, `game/src/view/` paints them, `game/src/audio/` makes the sounds. `tools/` holds the play-test scripts: `capture.cjs` takes the screenshots by playing with ordinary key presses, `playthrough.cjs` plays offline with every outside request blocked, `fuzz.cjs` throws random input at the game, and `rules.test.mjs` checks the survival rules under Node.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>

# Dillo Dash

A fast, easy, one-level platformer for phones, in the spirit of 16-bit green-hill speed runs. You play an
original character, an armadillo who runs, rolls and spins. Every level is generated from a seed word: same seed, same level.

**Play:** open `index.html` in a browser, or serve the folder (`python3 -m http.server`) and open it on your phone.
There is no build step and there are no dependencies. Any static host works.

| | Touch | Keyboard |
|---|---|---|
| Run | left half: ← → on the pad | ← → or A D |
| Jump | anywhere on the right half | Space, ↑ or W |
| Roll | ↓ on the pad while moving | ↓ or S |
| Launch | stand still, hold ↓, tap jump a few times, let go of ↓ | same |
| Pause | top right | Esc |

Share a level by putting its seed in the address: `index.html#mango-417`.

## Code

- `js/level.js`: seeded generator. Mostly level ground with loops, ramps, tubes, ledges, tiers, drops, bridges and spring routes; climbs keep it in one band of hills.
- `js/sim.js`: 60 Hz movement and rules. The runner rides paths by arc length, so slopes, loops and tubes all share one set of rules. Tune feel in `P`.
- `js/art.js`: all drawing. Shapes are baked once into small hard-edged sprites in Mega Drive colours, then copied each frame at about 320 pixels across. `js/audio.js`: synthesised effects and a seeded tune. `js/game.js`: loop, camera, input, screens.
- `test/levels.test.js`: `node test/levels.test.js [count] [first seed]` plays many seeds with bots and checks each can be finished.

## Where the feel comes from

Movement uses the Mega Drive games' per-frame values: acceleration, braking, slope pull (running, rolling up, rolling down),
air drag, jump height and release, slipping, landing on slopes, spring power, ring scatter. Sources:

- Sonic Physics Guide, Russian edition: [tiles and slopes](https://habr.com/ru/post/276669/), [running](https://habr.com/ru/post/276849/),
  [jumping and rolling](https://weekly-geekly.imtqy.com/articles/278373/index.html), [rings](https://habr.com/ru/post/305312/), [springs](https://habr.com/ru/post/306756/)
- [TASVideos: Sonic the Hedgehog](https://tasvideos.org/GameResources/Genesis/SonicTheHedgehog)
- Level design: [Green Hill Zone](https://www.bosnan.net/levels/sonic-green-hill-zone), [Yasuhara interview](https://www.gamedeveloper.com/design/game-design-psychology-the-full-hirokazu-yasuhara-interview),
  [10 ways in which Sonic wasn't about speed](https://www.gamedeveloper.com/design/10-ways-in-which-sonic-the-hedgehog-wasn-t-about-speed)

Deliberate differences, to keep it easy: loops pull less if you arrive slowly, you can steer after a rolling jump,
running past top speed never slows you, and there are no pits.
Enemy bounce, hurt knockback and camera values were not in these sources and are tuned by hand.

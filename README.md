# Dillo Dash

A fast, easy, one-level platformer for phones, in the spirit of 16-bit green-hill speed runs. You play an
original character, an armadillo who runs, rolls and spins. Every level is generated from a seed word: same seed, same level.

**Play:** open `index.html` in a browser, or serve the folder (`python3 -m http.server`) and open it on your phone.
There is no build step and there are no dependencies. Any static host works.

| | Touch | Keyboard |
|---|---|---|
| Run | left half of the screen | ← → or A D |
| Jump | right half | Space, ↑ or W |
| Roll (hold while moving), launch (hold still, let go) | Spin | ↓ or S |
| Pause | top right | Esc |

Share a level by putting its seed in the address: `index.html#mango-417`.

## Code

- `js/level.js`: seeded generator. Builds paths out of loops, ramps, tubes, valleys, hills, plunges and spring routes.
- `js/sim.js`: 60 Hz movement and rules. The runner rides paths by arc length, so loops need no special physics. Tune feel in `P`.
- `js/art.js`: all drawing. `js/audio.js`: synthesised effects and a seeded tune. `js/game.js`: loop, camera, input, screens.
- `test/levels.test.js`: `node test/levels.test.js [count] [first seed]` plays many seeds with bots and checks each can be finished.

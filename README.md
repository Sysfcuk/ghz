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
| Launch | stand still, hold ↓ to wind up (tap jump to hurry it), let go | same |
| Pause | top right | Esc |

Share a level by putting its seed in the address: `index.html#mango-417`.

## How a level works

The level is one long hillside. The road keeps splitting into three, stacked above each other, then joining up again:

- **High:** broken up by jumps, crumbling ledges and swinging or sliding platforms. Most of the good boxes are here.
- **Middle:** loops, ramps and rolling hills.
- **Low:** solid ground with rivers, log bridges and caves, and springs, lifts and pipes back up.

Miss a jump and you land on the road below, so nothing ends your run. Between splits there is a set piece: a giant loop,
a glass tube, a waterfall slide or a flat-out straight.

Hold close to top speed for about a second and you break into a **boost**: a higher top speed, and enemies bounce off you.
It runs down in a few seconds. Rings and smashed enemies top it up, and a full ring count gets you there sooner.

## Code

- `js/level.js`: seeded generator. `cells` are stretches with all three roads, `shows` are the set pieces, `fork` and `merge` join them.
- `js/sim.js`: 60 Hz movement and rules. The runner rides paths by arc length, so slopes, loops, tubes and moving platforms all share one set of rules. Tune feel in `P`.
- `js/art.js`: all drawing. Shapes are baked once into small hard-edged sprites in Mega Drive colours. Ground is baked in 256-pixel strips, a little each frame, so nothing big is ever redrawn. `js/audio.js`: synthesised effects, wind and a seeded tune. `js/game.js`: loop, camera, speed effects, input, screens.
- `test/levels.test.js`: `node test/levels.test.js [count] [first seed]` plays many seeds with bots and checks that each can be finished, that springs and pipes lead somewhere, and that all three roads get used.

## Where the feel comes from

Jumps, slopes, rolling, slipping, landing on slopes and ring scatter use the Mega Drive games' per-frame values. Sources:

- Sonic Physics Guide, Russian edition: [tiles and slopes](https://habr.com/ru/post/276669/), [running](https://habr.com/ru/post/276849/),
  [jumping and rolling](https://weekly-geekly.imtqy.com/articles/278373/index.html), [rings](https://habr.com/ru/post/305312/), [springs](https://habr.com/ru/post/306756/)
- [TASVideos: Sonic the Hedgehog](https://tasvideos.org/GameResources/Genesis/SonicTheHedgehog)

Running is deliberately quicker than the originals (top speed 8.5 pixels a frame instead of 6), and the boost is modelled on Sonic Advance 2:

- [Boost Mode](https://sonic.fandom.com/wiki/Boost_Mode), [Sonic Advance 2 mechanics](https://kb.speeddemosarchive.com/Sonic_Advance_2/General_Mechanics)
- [Vrrroom, whoosh](https://shawnhargreaves.com/blog/vrrroom-whoosh.html), on making speed look fast: clutter close to the camera, things hanging overhead, varied ground

Level design:

- [Green Hill Zone](https://sonic.fandom.com/wiki/Green_Hill_Zone_(Sonic_the_Hedgehog)) and [its layout](https://www.bosnan.net/levels/sonic-green-hill-zone)
- [Sonic's game design influence](https://gamedeveloper.com/pc/analysis-i-sonic-i-s-game-design-influence), [Yasuhara interview](https://www.gamedeveloper.com/design/game-design-psychology-the-full-hirokazu-yasuhara-interview),
  [10 ways in which Sonic wasn't about speed](https://www.gamedeveloper.com/design/10-ways-in-which-sonic-the-hedgehog-wasn-t-about-speed)

Other deliberate differences, to keep it easy: loops pull less if you arrive slowly, you can steer after a rolling jump,
running past top speed never slows you, small gaps are cleared by speed alone, and there are no pits or lives.
Enemy bounce, hurt knockback, boost and camera values are tuned by hand.

// node test/levels.test.js [count] [first seed]: plays many seeds with different players and checks each can be finished.
const { Level } = require('../js/level.js'), { Sim, autopilot } = require('../js/sim.js');
const assert = require('assert');
const N = +process.argv[2] || 300, FIRST = +process.argv[3] || 0, times = [], tops = [], avg = [], lanes = [0, 0, 0];
const noise = Level.rng('player' + FIRST);
const players = {
  holdRight: () => ({ right: true }),
  autopilot,
  masher(sim) {
    if (sim.frame % 20 === 0) sim.keys = { right: noise.chance(.8), left: noise.chance(.15), down: noise.chance(.2), jump: noise.chance(.4) };
    return sim.keys || {};
  },
};
assert.deepStrictEqual(JSON.stringify(Level.generate('MANGO-417').rings), JSON.stringify(Level.generate('mango 417').rings));
for (let i = FIRST; i < FIRST + N; i++) {
  const L = Level.generate('S-' + i);
  assert.strictEqual(new Set(L.gems.map(g => g.x)).size, 3, `${L.seed}: gems`);
  // Every way up has somewhere to go: a road above each spring, and a path on from each pipe.
  for (const p of L.pipes) assert(p.out && p.on, `${L.seed}: pipe`);
  for (const s of L.springs) assert([300, 500, 700].some(d => Level.surfacesAt(L, s.x + d).some(q => q.p.type === 'float' && q.y < s.y - 120)), `${L.seed}: spring at ${s.x} leads nowhere`);
  for (const [name, play] of Object.entries(players)) {
    const sim = new Sim(L);
    let last = 0, still = 0;
    while (!sim.done && sim.frame < 60 * 240) {
      sim.step(play(sim));
      const p = sim.p;
      assert(Number.isFinite(p.x + p.y + p.g + p.vx + p.vy), `${L.seed} ${name}: NaN at frame ${sim.frame}`);
      if (p.grounded && p.path.lane >= 0 && p.x > L.splits[0]) lanes[p.path.lane]++;
      const g = Level.mainAt(L, p.x);
      assert(!g || p.kind || p.y < g.y + 60, `${L.seed} ${name}: under the ground at ${p.x | 0} (${L.pieces})`);
      if (p.x > last + 1) { last = p.x; still = 0; } else still++;
      assert(name === 'masher' || still < 900, `${L.seed} ${name}: stuck at ${p.x | 0} s=${p.s | 0} g=${p.g}`);
      sim.events.length = 0;
    }
    assert(sim.done, `${L.seed} ${name}: did not finish, x=${sim.p.x | 0} of ${L.goal.x | 0}`);
    if (name === 'autopilot') { times.push(sim.time / 60); tops.push(sim.topSpeed); avg.push(L.goal.x / sim.time); }
  }
}
const stat = a => { a.sort((x, y) => x - y); return [a[0], a[a.length >> 1], a[a.length - 1]].map(v => v.toFixed(1)).join(' / '); };
console.log(`${N} seeds x ${Object.keys(players).length} players all finished`);
console.log('autopilot, min / median / max   time(s):', stat(times), '  top speed:', stat(tops), '  average speed:', stat(avg));
const share = lanes.map(v => v / (lanes[0] + lanes[1] + lanes[2]));
console.log('time on low / middle / high road:', share.map(v => Math.round(v * 100) + '%').join(' / '));
if (N >= 20) assert(share.every(v => v > .12), 'one of the roads is hardly used');

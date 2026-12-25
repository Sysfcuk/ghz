// Level generation. Pure: the same seed string always gives the same level.
// World units are "16-bit" pixels; y points down.
(function (root) {
  const TAU = Math.PI * 2;
  const NORMAL = 0, LOOP = 1, TUBE = 2, BRIDGE = 3;   // point kinds
  const open = k => k === LOOP || k === TUBE;                // you can only ride these, not land on them
  const GRAVITY = .21875, CLIMB = .3;     // no climb is steeper overall than a standing start can manage
  const BIN = 128;                        // width of a surface lookup bucket

  // ---- seeds -------------------------------------------------------------
  const WORDS = ('MANGO LEMON CORAL COMET PEBBLE TURBO CLOVER SUNNY BREEZE ROCKET MELON ZIPPY PALM LAGOON TANGO ' +
    'BUBBLE CHERRY DUNE FERN GECKO HULA JUNGLE KIWI LUCKY MOSSY NIMBUS PAPAYA QUARTZ RIVER SPARK THUNDER VIOLET WILLOW').split(' ');

  function randomSeed() {
    return WORDS[Math.random() * WORDS.length | 0] + '-' + (100 + Math.random() * 900 | 0);
  }
  function cleanSeed(s) {
    return String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20);
  }
  function rng(str) {
    let h = 2166136261;
    for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    const next = () => {
      h = h + 0x6D2B79F5 | 0;
      let t = Math.imul(h ^ h >>> 15, 1 | h);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
    next(); next();
    return {
      next,
      range: (a, b) => a + (b - a) * next(),
      int: (a, b) => Math.floor(a + (b - a + 1) * next()),
      chance: p => next() < p,
      pick: a => a[Math.floor(next() * a.length)],
      shuffle(a) {
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
      },
    };
  }

  // ---- paths: a polyline you ride by arc length --------------------------
  class Path {
    constructor(type) { this.type = type; this.X = []; this.Y = []; this.K = []; this.S = []; this.A = []; }
    add(x, y, k = NORMAL) {
      const n = this.X.length;
      if (n && Math.hypot(x - this.X[n - 1], y - this.Y[n - 1]) < 0.5) return;
      this.X.push(x); this.Y.push(y); this.K.push(k);
    }
    finish() {
      const { X, Y, S, A } = this, n = X.length;
      S[0] = 0;
      for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
      for (let i = 0; i < n; i++) {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
        A[i] = Math.atan2(Y[b] - Y[a], X[b] - X[a]);
      }
      this.len = S[n - 1];
      return this;
    }
    index(s) {
      let lo = 0, hi = this.S.length - 2;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (this.S[m] <= s) lo = m; else hi = m - 1; }
      return lo;
    }
    at(s) {
      const i = this.index(s), t = Math.min(1, Math.max(0, (s - this.S[i]) / (this.S[i + 1] - this.S[i])));
      let da = this.A[i + 1] - this.A[i];
      da -= Math.round(da / TAU) * TAU;
      return {
        x: this.X[i] + (this.X[i + 1] - this.X[i]) * t,
        y: this.Y[i] + (this.Y[i + 1] - this.Y[i]) * t,
        a: this.A[i] + da * t,
        k: Math.max(this.K[i], this.K[i + 1]),
      };
    }
  }

  // ---- generator ---------------------------------------------------------
  function generate(seedText) {
    const seed = cleanSeed(seedText) || 'MANGO-417';
    const R = rng(seed);
    const L = {
      seed, paths: [], rings: [], springs: [], boxes: [], bridges: [], foes: [], gems: [], loops: [], tubes: [], decor: [],
      theme: R.int(0, 3), pieces: [],
    };
    let x = -1700, y = 0, path;

    const begin = () => { path = new Path('main'); L.paths.push(path); path.add(x, y); };
    const flat = len => { for (let d = 8; d <= len; d += 8) path.add(x + d, y); x += len; path.add(x, y); };
    const ease = (len, dy) => {
      const n = Math.ceil(len / 8);
      for (let i = 1; i <= n; i++) path.add(x + len * i / n, y + dy * (1 - Math.cos(Math.PI * i / n)) / 2);
      x += len; y += dy;
    };
    const humps = (count, len, amp, drop) => {
      const n = Math.ceil(count * len / 8), x0 = x, y0 = y;
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        path.add(x0 + count * len * t, y0 + drop * (1 - Math.cos(Math.PI * t)) / 2 - amp * (1 - Math.cos(TAU * count * t)) / 2);
      }
      x += count * len; y += drop;
    };
    const ring = (rx, ry) => L.rings.push({ x: rx, y: ry });
    const groundY = gx => { const h = surface(path, gx); return h === null ? y : h; };
    const ringLine = (x0, count, gap = 26, up = 20) => { for (let i = 0; i < count; i++) ring(x0 + i * gap, groundY(x0 + i * gap) - up); };
    const ringArc = (cx, count, h) => {
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1) * 2 - 1, rx = cx + t * count * 13;
        ring(rx, groundY(cx) - 30 - h * (1 - t * t));
      }
    };
    const crawler = fx => L.foes.push({ type: 'crawler', x: fx, home: fx, range: R.range(24, 50), dir: -1 });
    const flyer = (fx, fy) => L.foes.push({ type: 'flyer', x: fx, y: fy, home: fx, homeY: fy, t: R.range(0, 6) });
    const box = (type, bx, by = groundY(bx)) => L.boxes.push({ type, x: bx, y: by });
    // Where a runner leaving (x0, y0) at speed v and angle a will be, frame by frame, with real gravity and air drag.
    const flight = (x0, y0, v, a, frames) => {
      const out = []; let px = x0, py = y0, vx = v * Math.cos(a), vy = v * Math.sin(a);
      for (let i = 0; i < frames; i++) {
        if (vx < 6) vx += .09375;
        if (vy < 0 && vy > -4) vx -= vx / 32;
        vy += GRAVITY; px += vx; py += vy; out.push([px, py]);
      }
      return out;
    };
    const float = (px, py, w, dy, amp, crumble) => {
      const p = new Path('float'); p.crumble = crumble;
      for (let d = 0; d <= w; d += 8) p.add(px + d, py + dy * d / w + amp * Math.sin(Math.PI * d / w));
      L.paths.push(p.finish()); return p;
    };
    const floatRings = (p, n, from = .3) => { for (let j = 0; j < n; j++) { const q = p.at(p.len * from + j * 26); ring(q.x, q.y - 20); } };
    const gem = (gx, gy) => L.gems.push({ x: gx, y: gy });

    const run = (a = 110, b = 230) => {           // open ground between features
      const x0 = x, len = R.range(a, b), k = R.next();
      flat(len);
      if (k < .35) ringLine(x0 + len * .3, R.int(3, 5));
      else if (k < .6) crawler(x0 + len * .6);
      else if (k < .75) box(R.pick(['rings', 'rings', 'shield', 'shoes']), x0 + len * .6);
    };
    const pieces = {
      loop() {
        ease(280, 80); flat(150);
        const r = 64, x0 = x, y0 = y, steps = 60, from = path.X.length;
        for (let j = 1; j <= steps; j++) { const t = TAU * j / steps; path.add(x0 + r * Math.sin(t), y0 - r + r * Math.cos(t), j === steps ? NORMAL : LOOP); }
        L.loops.push({ x: x0, y: y0, r, path, from, to: path.X.length - 1 });
        flat(170); ringLine(x - 100, 3);
      },
      // Jumpable ledges over the path: one easy step, one higher with something on it.
      tiers() {
        const n = R.int(2, 3), x0 = x; let px = x + 90;
        for (let i = 0; i < n; i++) {
          const w = R.pick([128, 160, 192]), up = i % 2 ? 150 : 76;
          const p = float(px, y - up, w, 0, 0, i % 2 === 1 && R.chance(.5));
          floatRings(p, 3, .3); if (i % 2 && R.chance(.6)) box(R.pick(['rings', 'shoes', 'shield']), px + w - 24, y - up);
          px += w + (i % 2 ? 70 : 40);
        }
        flat(px - x0 + 40);
        crawler(x0 + (px - x0) * .55);
      },
      bumps() { const n = R.int(2, 3), x0 = x, len = 230; humps(n, len, 34, 0); ringArc(x0 + len / 2, 4, 20); if (R.chance(.6)) flyer(x0 + len * 1.1, y - 86); },
      climb() { ease(250, -74); flat(R.range(90, 150)); if (R.chance(.6)) ringLine(x - 80, 3); ease(250, -74); flat(60); },
      drop() { flat(130); ringLine(x - 90, 3); y += R.pick([96, 112]); begin(); flat(200); if (R.chance(.5)) crawler(x - 20); },
      slide() { ease(R.range(330, 380), R.range(150, 180)); ringLine(x - 190, 5, 30); flat(260); },
      bridge() {
        flat(70);
        const x0 = x, w = 16 * R.int(13, 18);
        for (let d = 16; d <= w; d += 16) path.add(x0 + d, y, d === w ? NORMAL : BRIDGE);
        x += w; L.bridges.push({ x0, x1: x, y });
        const fx = x0 + w * R.range(.5, .7); L.foes.push({ type: 'fish', x: fx, y: y + 60, homeY: y + 60, t: R.range(0, 6) });
        ringLine(x0 + w * .2, 3); flat(80);
      },
      tube() {
        flat(100); ringLine(x - 80, 3);
        const r1 = 40, r2 = 68, from = path.X.length - 1, x0 = x, y0 = y, c2 = x0 + 84, c1 = c2 + R.range(70, 130);
        const arc = (cx, cy, r, side) => { for (let i = 1; i <= 26; i++) { const t = Math.PI * i / 26; path.add(cx + side * r * Math.sin(t), cy - r * Math.cos(t), TUBE); } };
        const line = (a, b, ly) => { const n = Math.ceil(Math.abs(b - a) / 8); for (let i = 1; i <= n; i++) path.add(a + (b - a) * i / n, ly, TUBE); };
        line(x0, c1, y0); arc(c1, y0 + r1, r1, 1); line(c1, c2, y0 + 2 * r1); arc(c2, y0 + 2 * r1 + r2, r2, -1);
        y = y0 + 2 * (r1 + r2);
        // Ledge below the mouth, for anyone who hops over it.
        const ledge = new Path('main'); ledge.wall = true;
        for (let lx = x0; lx < c2; lx += 8) ledge.add(lx, y);
        ledge.add(c2 + 40, y); L.paths.push(ledge);
        x = c2; line(x, x + 30, y); x += 30;
        L.tubes.push({ path, from, to: path.X.length - 1 });
        flat(260); ringLine(x - 170, 4);
      },
      // Speed decides the route: run off the ramp and you drop to the low road, roll into it and you reach the high one.
      ramp() {
        ease(360, 160); flat(70);
        const len = 150, rise = len * CLIMB;
        for (let i = 1; i <= 20; i++) { const t = i / 20; path.add(x + len * t, y - rise * t * t); }
        x += len; y -= rise;
        const a = -Math.atan2(2 * rise, len), x1 = x, y1 = y;
        y += 112; begin(); flat(620);
        const slow = flight(x1, y1, 8, a, 60), fast = flight(x1, y1, 10.8, a, 80);
        for (let f = 8; f < 50; f += 9) if (slow[f][1] < groundY(slow[f][0]) - 40) ring(slow[f][0], slow[f][1] - 18);
        let f = 26; while (f < 60 && !(fast[f][1] > y1 - 50 && below(slow, fast[f][0] - 50) > fast[f][1] + 24)) f++;
        const hx = fast[f][0] - 80, hy = Math.min(fast[f][1] + 8, y - 80), shelf = float(hx, hy, 384, 0, 0, false);
        floatRings(shelf, 5); box(R.pick(['rings', 'shoes', 'shield']), hx + 340, hy);
        crawler(x1 + 430);
      },
      spring() {
        flat(120); const sx = x, sy = y;
        L.springs.push({ x: sx, y: sy, power: 10 });
        for (let i = 0; i < 3; i++) ring(sx + 60 + i * 30, sy - 110 - i * 32);
        const x0 = x, a = float(sx + 200, sy - 160, 304, 0, 0, false), b = float(sx + 564, sy - 160, 176, 0, 0, true), c = float(sx + 800, sy - 144, 208, 0, 0, false);
        floatRings(a, 3); floatRings(b, 3); gem(c.X[0] + 176, sy - 196);
        flat(240); humps(2, 230, 28, 0); flat(300);
        crawler(x0 + 860); ringLine(x0 + 330, 4);
      },
    };

    // As in the original opening: open ground, a gentle slope, one enemy, then a loop that only asks you to keep going.
    begin(); flat(1980); ringLine(150, 4); ease(240, 50); flat(180); crawler(x - 40);
    const middle = ['spring', 'spring', 'spring', 'ramp', 'tiers', 'bridge', 'slide', 'drop', R.pick(['loop', 'ramp', 'tube'])];
    let must;
    for (let t = 0; t < 200; t++) { must = [R.pick(['bridge', 'tiers', 'bumps']), 'loop', ...R.shuffle(middle), 'tube', 'loop']; if (must.every((k, i) => k !== must[i - 1])) break; }
    const base = y;
    for (const k of must) {
      // What goes down comes back up, so the whole level stays in one band of hills.
      const need = { tube: 40, slide: 60, ramp: 60, drop: 60 }[k] ?? 150;
      while (y - base > need) { L.pieces.push('climb'); pieces.climb(); }
      L.pieces.push(k); pieces[k](); run();
    }
    flat(260); ringLine(x - 220, 6);
    L.goal = { x: x + 260, y };
    flat(1500);

    for (const p of L.paths) if (!p.len) p.finish();
    // Right-hand edges of high ground: solid from the low side.
    L.cliffs = L.paths.filter(p => p.type === 'main' && !p.wall).map(p => p.X[p.X.length - 1]);
    for (const t of L.tubes) L.cliffs.push(t.path.X[t.from]);
    L.end = x; L.top = Infinity; L.bottom = -Infinity;
    for (const p of L.paths) for (const v of p.Y) { L.top = Math.min(L.top, v); L.bottom = Math.max(L.bottom, v); }
    buildBins(L);
    decorate(L, R);
    return L;
  }

  // Height of one path at x, ignoring loops and tubes. Linear scan from the tail: only used while building.
  function surface(p, x) {
    for (let i = p.X.length - 2; i >= 0; i--) {
      if (!open(p.K[i]) && !open(p.K[i + 1]) && p.X[i] <= x && p.X[i + 1] >= x && p.X[i + 1] > p.X[i])
        return p.Y[i] + (p.Y[i + 1] - p.Y[i]) * (x - p.X[i]) / (p.X[i + 1] - p.X[i]);
    }
    return null;
  }
  // Height of a flight path as it passes x.
  function below(arc, x) { const q = arc.find(p => p[0] >= x); return q ? q[1] : Infinity; }

  function buildBins(L) {
    L.bins = new Map();
    for (const p of L.paths) for (let i = 0; i < p.X.length - 1; i++) {
      if (open(p.K[i]) || open(p.K[i + 1])) continue;
      for (let b = Math.floor(p.X[i] / BIN); b <= Math.floor(p.X[i + 1] / BIN); b++) {
        if (!L.bins.has(b)) L.bins.set(b, []);
        L.bins.get(b).push({ p, i });
      }
    }
  }
  // Every surface under or over x: [{p, s, y, a}]
  function surfacesAt(L, x) {
    const out = [];
    for (const { p, i } of L.bins.get(Math.floor(x / BIN)) || []) {
      if (p.X[i] <= x && x < p.X[i + 1]) {
        const t = (x - p.X[i]) / (p.X[i + 1] - p.X[i]);
        out.push({ p, x, s: p.S[i] + (p.S[i + 1] - p.S[i]) * t, y: p.Y[i] + (p.Y[i + 1] - p.Y[i]) * t, a: Math.atan2(p.Y[i + 1] - p.Y[i], p.X[i + 1] - p.X[i]) });
      }
    }
    return out;
  }
  function mainAt(L, x) { return surfacesAt(L, x).find(q => q.p.type === 'main') || null; }

  function decorate(L, R) {
    const busy = [...L.loops.map(l => [l.x, l.r + 60]), ...L.springs.map(s => [s.x, 40]), ...L.boxes.map(s => [s.x, 40]), ...L.bridges.map(b => [(b.x0 + b.x1) / 2, (b.x1 - b.x0) / 2 + 20]),
      ...L.tubes.map(t => [t.path.X[t.from] + 120, 190]), [L.goal.x, 70]];
    for (let x = -460; x < L.end - 40; x += R.range(30, 100)) {
      const q = mainAt(L, x);
      if (!q || busy.some(([bx, w]) => Math.abs(bx - x) < w)) continue;
      const steep = Math.abs(q.a) > .3, k = R.next();
      const type = steep ? (k < .6 ? 'tuft' : 'daisy') : k < .26 ? 'palm' : k < .46 ? 'sunflower' : k < .62 ? 'bush' : k < .8 ? 'daisy' : k < .92 ? 'tuft' : 'mushroom';
      L.decor.push({ type, x, y: q.y, s: R.range(.8, 1.25), f: R.chance(.5) ? 1 : -1, t: R.range(0, 6) });
    }
  }

  root.Level = { generate, randomSeed, cleanSeed, rng, surfacesAt, mainAt, NORMAL, LOOP, TUBE, BRIDGE, open };
})(typeof module === 'object' ? module.exports : window);

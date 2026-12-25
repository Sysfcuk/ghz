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

    const breather = () => {
      const x0 = x, len = R.range(260, 420);
      if (R.chance(.5)) humps(R.int(1, 2), len * .7, R.range(14, 30), R.range(0, 50)); else ease(len, R.range(20, 80));
      const w = x - x0, k = R.next();
      if (k < .4) ringLine(x0 + w * .25, R.int(3, 5));
      else if (k < .7) { ringArc(x0 + w * .5, 5, 46); crawler(x0 + w * .5); }
      else crawler(x0 + w * .65);
    };

    const pieces = {
      loop() {
        ease(R.range(320, 460), R.range(110, 190));
        flat(130);
        const n = R.chance(.35) ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const r = R.range(62, 72), x0 = x, y0 = y;
          const steps = Math.ceil(TAU * r / 7), from = path.X.length;
          for (let j = 1; j <= steps; j++) {
            const t = TAU * j / steps;
            path.add(x0 + r * Math.sin(t), y0 - r + r * Math.cos(t), j === steps ? NORMAL : LOOP);
          }
          L.loops.push({ x: x0, y: y0, r, path, from, to: path.X.length - 1 });
          for (let j = 0; j < 5; j++) { const t = TAU * (j + 1.5) / 7; ring(x0 + (r - 20) * Math.sin(t), y0 - r + (r - 20) * Math.cos(t)); }
          flat(i < n - 1 ? 250 : 190);
        }
      },
      // Speed decides the route: run off the ramp and you drop to the low road, roll into it and you reach the high one.
      ramp() {
        ease(R.range(420, 520), R.range(190, 230)); flat(110);
        const len = R.range(160, 190), rise = len * CLIMB;
        for (let i = 1; i <= 20; i++) { const t = i / 20; path.add(x + len * t, y - rise * t * t); }
        x += len; y -= rise;
        const a = -Math.atan2(2 * rise, len), x1 = x, y1 = y;
        y += R.range(140, 170);
        begin(); flat(140); ease(620, R.range(110, 150)); ease(520, R.range(110, 150));
        const slow = flight(x1, y1, 9, a, 90), fast = flight(x1, y1, 13, a, 90);   // typical run and roll take-offs
        for (let f = 8; f < 60; f += 9) if (slow[f][1] < groundY(slow[f][0]) - 40) ring(slow[f][0], slow[f][1] - 18);
        // The shelf goes where the fast arc is coming down and the slow one is already well below.
        let f = 30; while (f < 75 && !(fast[f][1] > y1 - 20 && below(slow, fast[f][0] - 50) > fast[f][1] + 30)) f++;
        const hx = fast[f][0] - 50, hy = fast[f][1] + 8, first = float(hx, hy, 440, 34, 6, false);
        floatRings(first, 5); box(R.pick(['rings', 'shoes', 'shield']), first.at(390).x, first.at(390).y);
        const second = float(hx + 440 + 85, hy + 50, 260, 14, 0, true); floatRings(second, 4);
        flat(120);
      },
      tube() {
        flat(80); ringLine(x - 70, 3);
        const r1 = 40, r2 = 68, from = path.X.length - 1, x0 = x, y0 = y, c2 = x0 + 84, c1 = c2 + R.range(70, 150);
        const arc = (cx, cy, r, side) => { for (let i = 1; i <= 26; i++) { const t = Math.PI * i / 26; path.add(cx + side * r * Math.sin(t), cy - r * Math.cos(t), TUBE); } };
        const line = (a, b, ly) => { const n = Math.ceil(Math.abs(b - a) / 8); for (let i = 1; i <= n; i++) path.add(a + (b - a) * i / n, ly, TUBE); };
        line(x0, c1, y0); arc(c1, y0 + r1, r1, 1); line(c1, c2, y0 + 2 * r1); arc(c2, y0 + 2 * r1 + r2, r2, -1);
        y = y0 + 2 * (r1 + r2);
        // Ledge below the mouth, for anyone who hops over it.
        const ledge = new Path('main'); ledge.wall = true;
        for (let lx = x0; lx < c2; lx += 8) ledge.add(lx, y);
        ledge.add(c2 + 40, y); L.paths.push(ledge);
        x = c2;
        line(x, x + 30, y); x += 30;
        L.tubes.push({ path, from, to: path.X.length - 1 });
        flat(140); ringLine(x - 90, 3); ease(300, R.range(50, 100));
      },
      sky() {
        flat(60); const sx = x, sy = y;
        L.springs.push({ x: sx, y: sy, power: 10 });
        for (let i = 0; i < 3; i++) ring(sx + 60 + i * 32, sy - 100 - i * 36);
        const span = R.range(1150, 1350), x0 = x;
        humps(3, span / 3, R.range(14, 26), R.range(60, 130));
        crawler(x0 + span * .45); if (R.chance(.5)) crawler(x0 + span * .75);
        ringLine(x0 + span * .55, 4); if (R.chance(.4)) box('rings', x0 + span * .3);
        // High road: solid, then a ledge that crumbles behind you, then the prize.
        let px = sx + 130, py = sy - 165, last;
        for (let i = 0; i < 3; i++) {
          const w = R.range(270, 330);
          last = float(px, py, w, R.range(8, 26), R.range(-12, 12), i === 1);
          floatRings(last, i === 1 ? 5 : 3);
          if (i < 2 && R.chance(.5)) flyer(px + w + 40, py - 78);
          px += w + R.range(60, 85); py += R.range(6, 26);
        }
        const g = last.at(last.len * .86); gem(g.x, g.y - 58);
        if (R.chance(.6)) { const q = last.at(last.len * .5); box(R.pick(['shoes', 'shield']), q.x, q.y); }
      },
      valley() {
        const w = R.range(340, 420), d = w * R.range(.4, .5);
        const x0 = x;
        ease(w, d); flat(50); ringLine(x0 + w * .6, 4); ease(w, -w * CLIMB * R.range(.8, 1));
        flat(40); ringArc(x - 10, 5, 40);
        ease(w, d * .8); flat(60);
      },
      hills() {
        const n = R.int(3, 4), len = R.range(260, 320), x0 = x;
        humps(n, len, len / 2 * CLIMB * R.range(.85, 1.05), R.range(140, 240));
        for (let i = 0; i < n; i++) if (i % 2 === 0) ringArc(x0 + len * (i + .5), 4, 22);
        flyer(x0 + len * 1.05, groundY(x0 + len) - 74);
        if (R.chance(.5)) flyer(x0 + len * 2.05, groundY(x0 + len * 2) - 74);
      },
      plunge() {
        const len = R.range(720, 960), x0 = x;
        ease(len, len * R.range(.46, .54)); flat(80);
        ringLine(x0 + len * .35, 7, 34);
        humps(1, 340, 48, 20);
      },
      bridge() {
        ease(220, 50); flat(70);
        const x0 = x, w = 16 * R.int(16, 22);
        for (let d = 16; d <= w; d += 16) path.add(x0 + d, y, d === w ? NORMAL : BRIDGE);
        x += w; L.bridges.push({ x0, x1: x, y });
        const fx = x0 + w * R.range(.45, .7); L.foes.push({ type: 'fish', x: fx, y: y + 60, homeY: y + 60, t: R.range(0, 6) });
        ringLine(x0 + w * .15, 3); flat(90); ease(260, R.range(20, 60));
      },
    };

    // As in the original opening: a clear run, a gentle slope, one enemy, then a loop that only asks you to keep going.
    begin(); flat(2060); ringLine(150, 4); ease(420, 80); flat(160); crawler(x - 40); ringLine(x - 20, 3); humps(1, 320, 40, 30);
    const middle = ['loop', 'ramp', 'ramp', 'sky', 'sky', 'sky', 'valley', 'hills', 'plunge', 'bridge', R.pick(['loop', 'tube', 'plunge']), R.pick(['bridge', 'hills', 'valley'])];
    let must;
    for (let t = 0; t < 200; t++) { must = ['loop', ...R.shuffle(middle), 'tube']; if (must.every((k, i) => k !== must[i - 1])) break; }
    for (const k of must) { L.pieces.push(k); pieces[k](); breather(); }
    ease(500, 120); flat(300); ringLine(x - 260, 8);
    L.goal = { x: x + 260, y };
    flat(1500);

    for (const p of L.paths) if (!p.len) p.finish();
    // Right-hand edges of high ground: solid from the low side.
    L.cliffs = L.paths.filter(p => p.type === 'main' && !p.wall).map(p => p.X[p.X.length - 1]);
    for (const t of L.tubes) L.cliffs.push(t.path.X[t.from]);
    L.end = x; L.bottom = y;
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
    for (let x = -460; x < L.end - 40; x += R.range(34, 120)) {
      const q = mainAt(L, x);
      if (!q || busy.some(([bx, w]) => Math.abs(bx - x) < w)) continue;
      const steep = Math.abs(q.a) > .3, k = R.next();
      const type = steep ? (k < .6 ? 'tuft' : 'daisy') : k < .26 ? 'palm' : k < .46 ? 'sunflower' : k < .62 ? 'bush' : k < .8 ? 'daisy' : k < .92 ? 'tuft' : 'mushroom';
      L.decor.push({ type, x, y: q.y, s: R.range(.8, 1.25), f: R.chance(.5) ? 1 : -1, t: R.range(0, 6) });
    }
  }

  root.Level = { generate, randomSeed, cleanSeed, rng, surfacesAt, mainAt, NORMAL, LOOP, TUBE, BRIDGE, open };
})(typeof module === 'object' ? module.exports : window);

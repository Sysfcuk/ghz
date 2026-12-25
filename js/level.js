// Level generation. Pure: the same seed string always gives the same level.
// World units are "16-bit" pixels; y points down.
(function (root) {
  const TAU = Math.PI * 2;
  const NORMAL = 0, LOOP = 1, TUBE = 2;   // point kinds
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
      seed, paths: [], rings: [], springs: [], pads: [], foes: [], gems: [], loops: [], tubes: [], decor: [],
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
    const pad = px => L.pads.push({ x: px, y: groundY(px), a: slopeAt(path, px) });
    const gem = (gx, gy) => L.gems.push({ x: gx, y: gy });

    const breather = () => {
      const x0 = x, len = R.range(260, 420);
      if (R.chance(.5)) humps(R.int(1, 2), len * .7, R.range(14, 30), R.range(0, 50)); else ease(len, R.range(20, 80));
      const w = x - x0, k = R.next();
      if (k < .4) ringLine(x0 + w * .25, R.int(4, 7));
      else if (k < .7) { ringArc(x0 + w * .5, 7, 52); crawler(x0 + w * .5); }
      else { crawler(x0 + w * .65); ringLine(x0 + w * .12, 4); }
    };

    const pieces = {
      loop() {
        ease(R.range(320, 460), R.range(110, 190));
        flat(60); pad(x - 20); flat(170);
        const n = R.chance(.35) ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const r = R.range(74, 98), x0 = x, y0 = y;
          const steps = Math.ceil(TAU * r / 7), from = path.X.length;
          for (let j = 1; j <= steps; j++) {
            const t = TAU * j / steps;
            path.add(x0 + r * Math.sin(t), y0 - r + r * Math.cos(t), j === steps ? NORMAL : LOOP);
          }
          L.loops.push({ x: x0, y: y0, r, path, from, to: path.X.length - 1 });
          for (let j = 0; j < 8; j++) { const t = TAU * (j + 1.5) / 10; ring(x0 + (r - 20) * Math.sin(t), y0 - r + (r - 20) * Math.cos(t)); }
          flat(i < n - 1 ? 250 : 190);
        }
      },
      ramp() {
        ease(R.range(380, 480), R.range(150, 220));
        flat(40); pad(x - 10); flat(130);
        const len = R.range(140, 180), rise = R.range(52, 66);
        for (let i = 1; i <= 20; i++) { const t = i / 20; path.add(x + len * t, y - rise * t * t); }
        x += len; y -= rise;
        const a = Math.atan2(2 * rise, len), v = 12.4;
        const x1 = x, y1 = y;
        // The far side sits lower; rings trace the jump you'd make at full tilt.
        y += R.range(130, 180);
        begin(); flat(120);
        ease(R.range(760, 900), R.range(220, 300));
        for (let f = 10; f < 88; f += 6) {
          const rx = x1 + v * Math.cos(a) * f, ry = y1 - 18 - v * Math.sin(a) * f + .11 * f * f;
          if (ry < groundY(rx) - 24) ring(rx, ry);
        }
        flat(120);
      },
      tube() {
        flat(80); ringLine(x - 70, 3); pad(x - 40);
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
        flat(140); ringLine(x - 90, 5); ease(300, R.range(50, 100));
      },
      sky() {
        flat(60); const sx = x, sy = y;
        L.springs.push({ x: sx, y: sy });
        for (let i = 0; i < 5; i++) ring(sx + 40 + i * 34, sy - 90 - i * 32);
        const span = R.range(1250, 1500), x0 = x;
        humps(3, span / 3, R.range(14, 26), R.range(60, 130));
        crawler(x0 + span * .3); if (R.chance(.6)) crawler(x0 + span * .63);
        ringLine(x0 + span * .42, 5);
        let px = sx + 150, py = sy - 185;
        const ends = [];
        for (let i = 0; i < 3; i++) {
          const w = R.range(300, 370), p = new Path('float'), amp = R.range(-14, 14), dy = R.range(8, 26);
          for (let d = 0; d <= w; d += 8) p.add(px + d, py + dy * d / w + amp * Math.sin(Math.PI * d / w));
          L.paths.push(p.finish());
          for (let j = 0; j < 5; j++) { const q = p.at(p.len * (.25 + j * .12)); ring(q.x, q.y - 20); }
          if (i < 2 && R.chance(.6)) flyer(px + w + 45, py - 45);
          ends.push(p);
          px += w + R.range(70, 100); py += R.range(4, 26);
        }
        const last = ends[2], g = last.at(last.len * .86);
        gem(g.x, g.y - 58);
        const q = last.at(last.len * .45); L.pads.push({ x: q.x, y: q.y, a: q.a });
      },
      valley() {
        const d = R.range(150, 210), w = R.range(330, 400);
        const x0 = x;
        ease(w, d); flat(50); ringLine(x0 + w * .55, 6); pad(x - 20); ease(w * .85, -d * .7);
        flat(40); ringArc(x - 10, 5, 40);
        ease(w, d * .8); flat(60);
      },
      hills() {
        const n = R.int(3, 4), len = R.range(260, 320), x0 = x;
        humps(n, len, R.range(48, 70), R.range(120, 220));
        for (let i = 0; i < n; i++) ringArc(x0 + len * (i + .5), 5, 26);
        flyer(x0 + len * 1.05, groundY(x0 + len) - 74);
        if (R.chance(.5)) flyer(x0 + len * 2.05, groundY(x0 + len * 2) - 74);
      },
      plunge() {
        const len = R.range(720, 960), x0 = x;
        ease(len, len * R.range(.46, .54)); flat(80);
        ringLine(x0 + len * .3, 12, 30);
        humps(1, 340, 60, 20);
      },
    };

    // Opening runway, then a shuffled bag that always holds the highlights.
    begin(); flat(1960); ringLine(120, 5); ease(420, 90); crawler(x - 60);
    const must = ['loop', 'loop', 'ramp', 'ramp', 'tube', 'sky', 'sky', 'sky', 'valley', 'hills', 'plunge'];
    must.push(R.pick(['loop', 'ramp', 'tube']), R.pick(['plunge', 'hills', 'tube']), R.pick(['loop', 'valley']), R.pick(['ramp', 'plunge']));
    R.shuffle(must);
    for (let i = 1; i < must.length; i++) {
      if (must[i] !== must[i - 1]) continue;
      for (let j = 0; j < must.length; j++) {
        if (must[j] !== must[i] && must[j - 1] !== must[i] && must[j + 1] !== must[i] &&
            must[i - 1] !== must[j] && must[i + 1] !== must[j]) { [must[i], must[j]] = [must[j], must[i]]; break; }
      }
    }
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
      if (!p.K[i] && !p.K[i + 1] && p.X[i] <= x && p.X[i + 1] >= x && p.X[i + 1] > p.X[i])
        return p.Y[i] + (p.Y[i + 1] - p.Y[i]) * (x - p.X[i]) / (p.X[i + 1] - p.X[i]);
    }
    return null;
  }
  function slopeAt(p, x) {
    const a = surface(p, x - 6), b = surface(p, x + 6);
    return a === null || b === null ? 0 : Math.atan2(b - a, 12);
  }

  function buildBins(L) {
    L.bins = new Map();
    for (const p of L.paths) for (let i = 0; i < p.X.length - 1; i++) {
      if (p.K[i] || p.K[i + 1]) continue;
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
    const busy = [...L.loops.map(l => [l.x, l.r + 60]), ...L.springs.map(s => [s.x, 40]), ...L.pads.map(s => [s.x, 36]),
      ...L.tubes.map(t => [t.path.X[t.from] + 120, 190]), [L.goal.x, 70]];
    for (let x = -460; x < L.end - 40; x += R.range(34, 120)) {
      const q = mainAt(L, x);
      if (!q || busy.some(([bx, w]) => Math.abs(bx - x) < w)) continue;
      const steep = Math.abs(q.a) > .3, k = R.next();
      const type = steep ? (k < .6 ? 'tuft' : 'daisy') : k < .26 ? 'palm' : k < .46 ? 'sunflower' : k < .62 ? 'bush' : k < .8 ? 'daisy' : k < .92 ? 'tuft' : 'mushroom';
      L.decor.push({ type, x, y: q.y, s: R.range(.8, 1.25), f: R.chance(.5) ? 1 : -1, t: R.range(0, 6) });
    }
  }

  root.Level = { generate, randomSeed, cleanSeed, rng, surfacesAt, mainAt, NORMAL, LOOP, TUBE };
})(typeof module === 'object' ? module.exports : window);

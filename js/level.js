// Level generation. Pure: the same seed string always gives the same level.
// World units are "16-bit" pixels; y points down.
(function (root) {
  const TAU = Math.PI * 2;
  const NORMAL = 0, LOOP = 1, TUBE = 2, BRIDGE = 3;   // point kinds
  const open = k => k === LOOP || k === TUBE;                // you can only ride these, not land on them
  const MOVE = { gravity: .21875, top: 8.5, air: .16 };        // the rules of flight, shared with sim.js
  const LANE = 240, G = 8;                // height between lanes, and the grid everything is laid out on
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

  // Where something leaving (x, y) at speed v and angle a will be, frame by frame, holding right all the way.
  function flight(x, y, v, a, frames) {
    const out = []; let vx = v * Math.cos(a), vy = v * Math.sin(a);
    for (let i = 0; i < frames; i++) {
      if (vx < MOVE.top) vx += MOVE.air;
      if (vy < 0 && vy > -4) vx -= vx / 32;
      vy += MOVE.gravity; x += vx; y += vy; out.push([x, y]);
    }
    return out;
  }

  // ---- generator ---------------------------------------------------------
  // The level is a hillside. A single road keeps splitting into three lanes, one above another, and joining up again:
  //   high    floating, broken by jumps, quickest and richest
  //   middle  floating, loops and ramps
  //   low     solid ground: water, caves, bridges, and ways back up
  // Fall off a lane and you land on the one below, so nothing here can end your run.
  function generate(seedText) {
    const seed = cleanSeed(seedText) || 'MANGO-417', R = rng(seed);
    const L = {
      seed, theme: R.int(0, 3), pieces: [], paths: [], movers: [], pipes: [], loops: [], tubes: [], splits: [],
      rings: [], springs: [], boxes: [], bridges: [], foes: [], gems: [],
      falls: [], wet: [], pillars: [], caves: [], hills: [], posts: [], decor: [], stamps: [],
    };
    const many = (a, b) => G * R.int(a, b);       // a random length on the 8-pixel grid

    // The base line that all three lanes follow, one height every 8 pixels.
    const START = -1704, line = [0];
    const end = () => START + (line.length - 1) * G;
    const lay = (w, f) => { const y0 = line[line.length - 1], n = Math.round(w / G); for (let i = 1; i <= n; i++) line.push(y0 + f(i / n)); };
    const flat = w => lay(w, () => 0), slope = (w, dy) => lay(w, t => dy * (1 - Math.cos(Math.PI * t)) / 2);
    const base = x => { const i = Math.min(line.length - 1, Math.max(0, (x - START) / G)), a = Math.floor(i); return line[a] + ((line[a + 1] ?? line[a]) - line[a]) * (i - a); };

    // A lane draws paths along the base line, at its own height.
    class Lane {
      constructor(type, n) { this.type = type; this.n = n; this.off = 0; this.bends = []; this.path = null; this.x = START; this.lip = null; }
      y(x) {
        let h = base(x) + this.off;
        for (const b of this.bends) { const t = (x - b.x) / b.w; if (t > -1 && t < 1) h += b.h * (1 + Math.cos(Math.PI * t)) / 2; }
        return h;
      }
      add(x, k, up = 0) {
        const t = this.lip === null ? 1 : (x - this.lip) / 64;      // edges after a gap curl down, to catch a jump that falls just short
        this.path.add(x, this.y(x) - up + (t < 1 ? 26 * (1 - t) ** 2 : 0), k);
      }
      open(lip) { this.path = new Path(this.type); this.path.lane = this.n; L.paths.push(this.path); this.lip = lip ? this.x : null; this.add(this.x); }
      to(x1, k = NORMAL) { x1 = Math.round(x1 / G) * G; if (!this.path) this.open(true); for (let x = this.x + G; x <= x1; x += G) this.add(x, x === x1 ? NORMAL : k); this.x = x1; }
      skip(gap) { this.path = null; this.x += gap; }
      ramp(len, rise) {
        const n = len / G; for (let i = 1; i <= n; i++) this.add(this.x + i * G, NORMAL, rise * (i / n) ** 2);
        this.x += len; const { X, Y } = this.path, e = X.length - 1;
        return { x: X[e], y: Y[e], a: Math.atan2(Y[e] - Y[e - 1], X[e] - X[e - 1]) };
      }
      loop(r) {
        const { path, x } = this, y = this.y(x), from = path.X.length, n = Math.round(r * .8);
        for (let j = 1; j <= n; j++) { const t = TAU * j / n; path.add(x + r * Math.sin(t), y - r + r * Math.cos(t), j === n ? NORMAL : LOOP); }
        L.loops.push({ x, y, r, path, from, to: path.X.length - 1, lane: this.n });
        const m = Math.round(r / 9); for (let j = 2; j <= m - 2; j++) { const t = TAU * j / m; ring(x + (r - 20) * Math.sin(t), y - r + (r - 20) * Math.cos(t)); }
      }
    }
    const low = new Lane('main', 0), mid = new Lane('float', 1), high = new Lane('float', 2);

    // ---- things that sit on lanes
    const ring = (x, y) => L.rings.push({ x, y });
    const row = (lane, x, n, up = 20, gap = 26) => { for (let i = 0; i < n; i++) ring(x + i * gap, lane.y(x + i * gap) - up); };
    const arc = (lip, v, from, to, every = 5) => flight(lip.x, lip.y - 18, v, lip.a, to).forEach(([x, y], i) => { if (i >= from && (i - from) % every === 0) ring(x, y); });
    const hop = (lane, x, n = 4, h = 34) => { for (let i = 0; i < n; i++) { const t = i / (n - 1) * 2 - 1, rx = x + t * n * 13; ring(rx, lane.y(rx) - 34 - h * (1 - t * t)); } };
    // A gap to jump. At a boost you clear it anyway; short of that you need the button, or it's down a lane.
    const hole = (lane, x) => { const w = many(23, 27); lane.to(x); hop(lane, x + w / 2, 6, 46); lane.skip(w); };
    const crawler = (lane, x) => L.foes.push({ type: 'crawler', x, y: lane.y(x) - 12, a: 0, home: x, range: R.range(24, 46), dir: -1, p: lane.path });
    const flyer = (x, y) => L.foes.push({ type: 'flyer', x, y, home: x, homeY: y, t: R.range(0, 6) });
    const box = (type, x, y) => L.boxes.push({ type, x, y });
    const goodie = () => R.pick(['rings', 'rings', 'shield', 'shoes']);
    const spring = (x, y, power = 11) => L.springs.push({ x, y, power });
    const ledge = (x, y, w, crumble) => {
      const p = new Path('float'); p.thin = true; p.crumble = crumble; p.lane = -1;
      for (let d = 0; d <= w; d += G) p.add(x + d, y);
      L.paths.push(p.finish()); return p;
    };
    const mover = (x, y, w, move) => {
      const p = new Path('mover'); p.move = move; p.w = w; p.lane = -1;
      for (let d = 0; d <= w; d += G) p.add(x - w / 2 + d, y);
      L.movers.push(p.finish()); return p;
    };
    const spots = [];                                    // places worth hiding a gem
    const gem = (lane, x, y) => spots.push({ x, y, lane });
    const sample = (x0, x1, f) => { const out = []; for (let x = x0; x <= x1; x += G) out.push(Math.round(f(x))); return out; };
    const wet = (x0, x1, deep = 12) => L.wet.push({ x0, x1, deep, y: sample(x0, x1, x => low.y(x)) });
    const fall = (x, w, y0, y1, front = false) => L.falls.push({ x, w, y0: Math.round(y0), y1: Math.round(y1), front });
    const cave = (x0, x1) => L.caves.push({ x0, x1, top: sample(x0, x1, x => mid.y(x) + 24), bot: sample(x0, x1, x => low.y(x) + 8) });
    const pillars = (x0, x1, step = 40) => { for (let x = x0 + many(4, 12); x < x1 - 60; x += many(step - 10, step + 12)) L.pillars.push({ x, w: many(5, 9), y0: mid.y(x) + 20, y1: low.y(x) + 30 }); };
    // Two steps up from one lane to the next.
    const ladder = (lane, x, prize) => {
      const y = lane.y(x), a = ledge(x, y - 84, 112), b = ledge(x + 152, lane.y(x + 152) - 166, 112, R.chance(.35));
      for (let i = 0; i < 3; i++) { ring(x + 30 + i * 26, y - 104); }
      if (prize) box(prize, b.X[0] + 84, b.Y[0]); else for (let i = 0; i < 3; i++) ring(b.X[0] + 30 + i * 26, b.Y[0] - 20);
    };
    // A spring up to the next lane; `up` stands it on a ledge, so taking it is a choice.
    const lift = (lane, x, up) => {
      const y = lane.y(x); if (up) { ledge(x - 40, y - 60, 80); spring(x, y - 60, 10); } else spring(x, y);
      for (let i = 0; i < 4; i++) ring(x + 26 + i * 20, y - 90 - i * 34);
    };
    const bridge = (lane, w) => {
      const x0 = lane.x, y = lane.y(x0); lane.to(x0 + w, BRIDGE); L.bridges.push({ x0, x1: x0 + w, y, lane: lane.n });
      const fx = x0 + w * R.range(.45, .7); L.foes.push({ type: 'fish', x: fx, y: y + 60, homeY: y + 60, t: R.range(0, 6) });
      row(lane, x0 + w * .15, 4);
    };

    // ---- cells: a stretch of hillside with all three lanes on it
    let ending = false;                                  // the upper roads run out soon: no point sending anyone up
    let deep = 0;                                        // how many times the road has forked so far
    const cells = {
      // Middle: a kicker over a hole. Walk off it and you drop, run and you clear it, boost and it throws you onto the high road.
      run() {
        const x0 = end(), w = many(172, 192), k = x0 + many(64, 74), gap = many(28, 33), x1 = x0 + w;
        slope(w, R.range(20, 80));
        high.bends.push({ x: k + gap + 260, w: 420, h: 50 });
        const y = mid.y(k - 300);
        mid.to(k - 128); row(mid, k - 330, 6); if (R.chance(.5)) box(goodie(), x0 + 190, mid.y(x0 + 190));
        const lip = mid.ramp(128, 64); arc(lip, 8, 5, 48, 6); mid.skip(gap); mid.to(x1);
        crawler(mid, x1 - many(40, 50)); if (R.chance(.7)) ladder(mid, x1 - 330, R.chance(.5) && goodie());

        high.to(x0 + many(24, 30)); let px = high.x + 88; const back = k + gap;
        while (px < back - 190) { const p = ledge(px, high.y(px), 112, true); ring(px + 30, p.Y[0] - 20); ring(px + 56, p.Y[0] - 20); ring(px + 82, p.Y[0] - 20); px += 112 + many(10, 14); }
        gem(2, px - 60, high.y(px) - 74);
        high.skip(back - high.x); high.to(x1); row(high, back + 330, 7); box(R.pick(['shoes', 'shoes', 'rings', 'shield']), back + 600, high.y(back + 600));

        low.to(x1); cave(x0 + 40, k - 40); pillars(k + gap + 150, x1);
        fall(k + gap / 2, many(8, 12), high.y(k) + 30, low.y(k + gap / 2)); wet(k - 40, k + gap + 60);
        crawler(low, x0 + many(30, 40)); crawler(low, x0 + many(54, 60)); row(low, x0 + 80, 4);
        const q = ledge(x0 + 200, low.y(x0 + 200) - 80, 144, true); gem(0, q.X[0] + 72, q.Y[0] - 44); if (R.chance(.6)) box(goodie(), k + gap + 330, low.y(k + gap + 330));
        lift(low, k + gap + 180, deep > 1 && R.chance(.6)); hop(low, k + gap / 2, 5, 40);
      },
      // Middle: a dip, then one or two loops, with the high road arching over the top. Low: a lake with log bridges.
      loop() {
        const x0 = end(), dip = 360, w = many(136, 156), r = R.pick([96, 104, 112]), l1 = x0 + dip + many(26, 32), two = R.chance(.5), l2 = l1 + r * 2 + many(18, 22), x1 = x0 + dip + w;
        slope(dip, 104); flat(w);
        for (const x of two ? [l1, l2] : [l1]) high.bends.push({ x, w: r * 2.6, h: -64 });
        mid.to(l1); row(mid, x0 + 150, 6); mid.loop(r); if (two) { mid.to(l2); mid.loop(r); }
        if (two || R.chance(.5)) hole(mid, x1 - many(38, 46)); mid.to(x1); if (!two) { ladder(mid, l1 + r + 160, goodie()); }

        high.to(x1); for (const x of two ? [l1, l2] : [l1]) row(high, x - 78, 7, 20, 26); box(goodie(), x1 - 200, high.y(x1 - 200)); if (R.chance(.5)) crawler(high, x1 - 420);

        low.to(x0 + dip + 72); let b = 0;
        while (low.x < x1 - 420) {
          const bx = low.x, bw = many(26, 34); bridge(low, bw); b++;
          fall(bx + bw * R.range(.3, .7), many(5, 13), mid.y(bx) + 34, low.y(bx) + 60); if (R.chance(.6)) fall(bx + bw * R.range(.05, .2), many(2, 3), mid.y(bx) + 34, low.y(bx) + 60);
          low.to(low.x + many(13, 20));
        }
        low.to(x1); if (!ending) lift(low, x1 - 170, R.chance(.5)); gem(0, x1 - 330, low.y(x1) - 110);
      },
      // All three lanes plunge together. Low is a river running down the hill.
      dive() {
        const x0 = end(), w = many(86, 104), x1 = x0 + 160 + w + 360;
        flat(160); slope(w, R.range(200, 262)); flat(360);
        const open = R.chance(.55); hole(open ? mid : high, x1 - many(28, 32));
        for (const l of [mid, high]) { l.to(x1); row(l, x0 + 160 + w * .25, 9, 20, 30); }
        low.to(x1); wet(x0 + 120, x1 - 80, 14); row(low, x0 + 160 + w * .3, 8, 20, 30); pillars(x0, x1, 34);
        const fx = x1 - 200; fall(open ? x1 - 150 : fx, 72, (open ? high : mid).y(fx) + 36, low.y(fx), true); fall(x0 + 90, 48, mid.y(x0) + 34, low.y(x0 + 90));
        if (R.chance(.5)) flyer(x1 - 120, high.y(x1) - 60);
      },
      // Rolling hills. High: swinging and sliding platforms between islands.
      waves() {
        const x0 = end(), n = 3, len = many(45, 51), amp = R.range(38, 46), dy = R.range(20, 70), w = n * len, x1 = x0 + 120 + w + 200;
        flat(120); lay(w, t => dy * (1 - Math.cos(Math.PI * t)) / 2 - amp * (1 - Math.cos(TAU * n * t)) / 2); flat(200);
        mid.to(x1); low.to(x1);
        for (let i = 0; i < n; i++) { const c = x0 + 120 + len * (i + .5); hop(mid, c, 4, 16); if (i) flyer(c - len / 2, mid.y(c - len / 2) - 84); if (i < 2) { const t = c + len / 2; wet(t - 88, t + 88, 18); hop(low, c, 3, 14); fall(t, many(3, 7), mid.y(t) + 34, low.y(t)); } }
        crawler(low, x1 - 130); pillars(x0, x1, 48); if (!ending) lift(mid, x1 - 110, R.chance(.5));

        const a = x0 + 96, S = x1 - 80 - a, hy = x => high.y(x), at = k => a + G * Math.round(S * k / G);
        high.to(a);
        mover(at(.17), hy(at(.17)), 96, { kind: 'h', a: 56, t: 190, ph: R.range(0, 6) });
        high.skip(at(.34) - a); high.to(at(.34) + 176); row(high, high.x - 130, 4); if (R.chance(.5)) crawler(high, high.x - 90);
        mover(at(.68), hy(at(.68)), 96, { kind: 'swing', a: 118, t: 170, ph: R.range(0, 6) }); gem(2, at(.68), hy(at(.68)) - 78);
        high.skip(at(.9) - high.x); high.to(x1);
      },
      // Uphill, broken into islands. The way up to the high road is a lift; under the ground is a pipe.
      rise() {
        const x0 = end(), w1 = many(56, 64), w2 = many(114, 128), x1 = x0 + w1 + w2;
        slope(w1, -R.range(56, 84)); flat(w2);
        const g1 = x0 + w1 + 64;
        mid.to(g1); mover(g1 + 88, mid.y(g1), 80, { kind: 'v', a: 226, t: 230, ph: R.range(0, 6) }); mid.skip(176);
        mid.to(mid.x + many(24, 30)); row(mid, mid.x - 120, 3); const g2 = mid.x; hop(mid, g2 + 60, 5, 30); mid.skip(120); mid.to(x1);
        high.to(g1 - 60); high.skip(232); high.to(high.x + many(18, 24)); hop(high, high.x + 64, 5, 30); gem(2, high.x + 64, high.y(high.x) - 96); high.skip(128); high.to(x1); box(goodie(), x1 - 130, high.y(x1 - 130));
        low.to(x1); cave(x0 + 60, g1 - 20); crawler(low, x0 + w1 * .6); row(low, x0 + 60, 5);
        fall(g2 + 60, 64, high.y(g2) + 30, low.y(g2)); wet(g2 - 40, g2 + 160);
        pipe(g2 + 200);
      },
    };
    // A glass pipe from the low road up to the middle one: run into it and it carries you.
    const pipe = x => {
      const y = low.y(x), top = mid.y(x), r = 56, p = new Path('pipe'); p.lane = -1; p.add(x, y, TUBE);
      for (let i = 1; i <= 14; i++) { const t = Math.PI / 2 * i / 14; p.add(x + r * Math.sin(t), y - r + r * Math.cos(t), TUBE); }
      for (let v = y - r - G; v > top + r; v -= G) p.add(x + r, v, TUBE);
      for (let i = 0; i <= 14; i++) { const t = Math.PI / 2 * i / 14; p.add(x + 2 * r - r * Math.cos(t), top + r - r * Math.sin(t), TUBE); }
      p.finish(); const outX = x + 2 * r, out = L.paths.find(q => q.lane === 1 && q.X[0] <= outX && q.X[q.X.length - 1] > outX + 40);
      L.pipes.push({ path: p, on: low.path, x, y, out, outX }); L.tubes.push({ path: p, from: 0, to: p.X.length - 1, pipe: true });
      row(low, x - 130, 4);
    };

    // One road becomes three. Either the middle lane carries straight on, or a kicker sorts you by speed.
    const fork = kind => {
      deep++; low.to(end());
      const O = low.off;
      if (kind === 'kick') { flat(128); const lip = low.ramp(128, 64); arc(lip, 8, 5, 46, 6); }
      const c = end(), road = low.path, W = 760;
      flat(W); L.splits.push(c); mid.off = O; high.off = O - LANE; low.off = O + LANE;
      low.path = null; low.x = c; low.open(); low.to(c + W); mid.path = high.path = null;
      if (kind === 'kick') { mid.x = c + 232; high.x = c + 216; high.bends.push({ x: c + 340, w: 420, h: 52 }); }
      else { mid.x = c; mid.open(); road.next = mid.path; ladder(mid, c + 150); high.x = c + 440; }
      mid.to(c + W); high.to(c + W);
      if (kind === 'kick') { row(high, c + 420, 5); fall(c + 116, 80, O + base(c) - 210, low.y(c)); wet(c, c + 240); }
      else { fall(c + 26, 40, mid.y(c) + 26, low.y(c)); wet(c, c + 110); cave(c + 130, c + 480); }
      crawler(low, c + 560); row(low, c + 300, 5); lift(low, c + W - 90, deep > 1); pillars(c + 480, c + W, 30);
      if (deep > 1 && R.chance(.6)) crawler(mid, c + W - 130);
    };
    // Three become one: the upper lanes end in the air over a long slope, which turns the drop into speed.
    const merge = () => {
      const c = end(); flat(240); slope(760, R.range(130, 170)); flat(200);
      low.to(end());
      for (const l of [mid, high]) arc(l.ramp(96, 32), 8.5, 6, l === mid ? 54 : 74, 8);
      fall(c + 56, 72, mid.y(c) + 20, low.y(c + 56)); fall(c + 64, 32, high.y(c) + 20, mid.y(c)); wet(c - 40, c + 170);
      hill(c + 190, end() - 40, 170);
      mid.path = high.path = null;
    };
    // A bank of cliffs behind the single road, with water coming down it.
    const hill = (x0, x1, h) => {
      const a = R.range(0, 6), n = (x1 - x0) / 520 | 0, top = x => { const t = Math.min(1, Math.min(x - x0, x1 - x) / 150); return low.y(x) - (h + 26 * Math.sin(x / 97 + a) + 14 * Math.sin(x / 41 + a)) * Math.sin(t * Math.PI / 2) ** .6; };
      L.hills.push({ x0, x1, top: sample(x0, x1, top), bot: sample(x0, x1, x => low.y(x) + 8) });
      for (let i = 0; i < n; i++) { const x = x0 + (i + R.range(.35, .65)) * (x1 - x0) / n; fall(x, many(5, 14), top(x) + 10, low.y(x)); }
    };

    // ---- showpieces on the single road
    const shows = {
      mega() {
        const x0 = end(), r = many(17, 19), w = many(130, 150); slope(480, 150); flat(w); const c = x0 + 480 + many(46, 54);
        low.to(c); row(low, x0 + 200, 8); low.loop(r); low.to(end()); hill(c - r - 330, c + r + 420, 210); row(low, c + r + 160, 6);
      },
      tube() {
        flat(200); low.to(end()); row(low, end() - 150, 5);
        const { path } = low, x0 = end(), y0 = low.y(x0), r1 = 44, r2 = 76, c2 = x0 + 96, c1 = c2 + many(12, 20), from = path.X.length - 1;
        const bend = (cx, cy, r, side) => { for (let i = 1; i <= 26; i++) { const t = Math.PI * i / 26; path.add(cx + side * r * Math.sin(t), cy - r * Math.cos(t), TUBE); } };
        const along = (a, b, y) => { const n = Math.ceil(Math.abs(b - a) / 8); for (let i = 1; i <= n; i++) path.add(a + (b - a) * i / n, y, TUBE); };
        along(x0, c1, y0); bend(c1, y0 + r1, r1, 1); along(c1, c2, y0 + 2 * r1); bend(c2, y0 + 2 * r1 + r2, r2, -1);
        low.off += 2 * (r1 + r2);
        const y = low.y(x0), under = new Path('main'); under.wall = true; under.lane = 0;      // ledge below the mouth, for anyone who hops over it
        for (let lx = x0; lx < c2; lx += 8) under.add(lx, y);
        under.add(c2 + 40, y); L.paths.push(under);
        flat(128); along(c2, end(), y); low.x = end(); L.tubes.push({ path, from, to: path.X.length - 1 });
        slope(420, 90); flat(560); low.to(end()); row(low, end() - 720, 8); hill(c1 + 60, end() - 60, 190);
      },
      cascade() {
        const x0 = end(), w = many(94, 106); flat(160); slope(w, R.range(270, 310)); flat(280); low.to(end()); row(low, x0 + 160 + w * .3, 10, 20, 30);
        const fx = end() - 190; hill(x0 + 60, end() + 100, 190); fall(fx, 96, low.y(fx) - 190, low.y(fx), true); wet(x0 + 120, end() - 8, 14);
        flat(128); arc(low.ramp(128, 60), 11, 6, 62, 6); const c = end(); low.path = null; low.x = c; low.off += 128; low.open();
        flat(980); low.to(end()); wet(c, c + 700, 14); hill(c + 240, end() - 40, 150); crawler(low, end() - 120);
      },
      speedway() {
        const x0 = end(), w = many(215, 240); slope(320, 90); lay(w, t => 60 * t - 11 * (1 - Math.cos(TAU * 5 * t))); flat(120); low.to(end());
        box('shoes', x0 + 380, low.y(x0 + 380)); for (let i = 0; i < 4; i++) row(low, x0 + 480 + i * w / 4.4, 7);
        for (let x = x0 + 420; x < end() - 200; x += 168) L.posts.push({ x, y: low.y(x) });
        crawler(low, x0 + 520 + w * .42); crawler(low, x0 + 520 + w * .64); hill(x0 + 300, end() - 60, 130);
      },
    };

    // ---- put it together
    flat(1704 + 560); row(low, 170, 5); slope(400, 120); flat(440); const l0 = end() - 192; low.to(l0); low.loop(104); low.to(end()); hill(l0 - 420, end() - 60, 150);
    slope(320, 60); flat(320); low.to(end()); row(low, end() - 400, 8);
    const bag = R.shuffle(['loop', 'loop', 'loop', 'dive', 'dive', 'waves', 'waves', 'rise', 'rise']), finale = R.shuffle(['mega', 'tube', 'cascade', 'speedway']), forks = R.shuffle(['kick', 'kick', 'ledge']);
    for (let i = 0; i < 4; i++) {
      fork(i ? forks[i - 1] : 'ledge');
      // Each stretch has the ramp somewhere in it, and never the same thing twice.
      const own = ['run']; while (own.length < 3 && bag.length) { const j = bag.findIndex(k => !own.includes(k)); if (j < 0) break; own.push(...bag.splice(j, 1)); }
      R.shuffle(own).forEach((k, j) => { ending = j === own.length - 1; L.pieces.push(k); cells[k](); });
      merge(); L.pieces.push(finale[i]); shows[finale[i]]();
    }
    flat(420); low.to(end()); row(low, end() - 330, 8); L.goal = { x: end() + 200, y: low.y(end()) };
    flat(1800); low.to(end());

    // Three gems: one up high, one down low, one anywhere, spread out along the level.
    R.shuffle(spots); const taken = [], far = s => taken.every(q => Math.abs(q.x - s.x) > 2500);
    for (const want of [2, 0, -1]) { const s = spots.find(q => (want < 0 || q.lane === want) && far(q)) || spots.find(q => !taken.includes(q)); taken.push(s); }
    L.gems = taken.map(({ x, y, lane }) => ({ x, y, lane }));

    for (const p of L.paths) if (!p.len) p.finish();
    // Right-hand edges of solid ground: walls from the low side.
    L.cliffs = L.paths.filter(p => p.type === 'main' && !p.wall).map(p => p.X[p.X.length - 1]);
    for (const t of L.tubes) if (!t.pipe) L.cliffs.push(t.path.X[t.from]);
    L.end = end(); L.top = Infinity; L.bottom = -Infinity;
    for (const p of L.paths) for (const v of p.Y) { L.top = Math.min(L.top, v); L.bottom = Math.max(L.bottom, v); }
    buildBins(L);
    // Columns only stand where there's a road for them to hold up.
    L.pillars = L.pillars.filter(o => [o.x - 8, o.x + o.w / 2, o.x + o.w + 8].every(x => surfacesAt(L, x).some(q => q.p.lane === 1 && !q.p.thin)));
    decorate(L, R);
    return L;
  }

  // Where a sliding, rising or swinging platform is at frame t, relative to its resting place.
  function shift(p, t) {
    const m = p.move, a = TAU * t / m.t + m.ph;
    if (m.kind === 'h') return [m.a * Math.sin(a), 0];
    if (m.kind === 'v') return [0, -m.a * (1 - Math.cos(a)) / 2];
    const th = .85 * Math.sin(a); return [m.a * Math.sin(th), m.a * (Math.cos(th) - 1)];
  }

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

  // Plants, rocks and everything else that never moves or matters. `stamps` are baked into the ground, `decor` is alive.
  function decorate(L, R) {
    const busy = [...L.loops.map(l => [l.x, l.r + 50, l.y]), ...L.springs.map(s => [s.x, 44, s.y]), ...L.boxes.map(s => [s.x, 40, s.y]), ...L.bridges.map(b => [(b.x0 + b.x1) / 2, (b.x1 - b.x0) / 2 + 20, b.y]),
      ...L.tubes.map(t => { const { X, Y } = t.path; return t.pipe ? [X[0] + 50, 100, Y[0]] : [X[t.from] + 120, 200, Y[t.to]]; }), ...L.pipes.map(p => [p.outX, 90, p.path.Y[p.path.Y.length - 1]]),
      ...L.falls.map(f => [f.x, f.w / 2 + 16, f.y1]), ...L.wet.map(w => [(w.x0 + w.x1) / 2, (w.x1 - w.x0) / 2, w.y[0], true]), [L.goal.x, 80, L.goal.y]];
    for (const p of L.paths) {
      if (p.wall || p.lane < 0 || p.X[p.X.length - 1] - p.X[0] < 150) continue;
      const last = p.X[p.X.length - 1];
      const roof = (x, y) => surfacesAt(L, x).some(q => q.y < y - 40 && q.y > y - 170);
      const put = (x, choose, list, extra) => {
        const q = surfacesAt(L, x).find(o => o.p === p); if (!q || busy.some(([bx, w, by, wide]) => Math.abs(bx - x) < w && (wide ? p.lane === 0 : Math.abs(by - q.y) < 90))) return;
        const type = choose(Math.abs(q.a) > .3, R.next(), roof(x, q.y)); if (type) list.push({ type, x: Math.round(x), y: Math.round(q.y), f: R.chance(.5) ? 1 : -1, t: R.range(0, 6), ...extra });
      };
      for (let x = Math.max(-460, p.X[0] + 30); x < last - 24; x += R.range(54, 150)) put(x, (steep, k, roofed) => steep ? null : k < .38 ? (roofed ? 'fern' : 'palm') : k < .68 ? 'sunflower' : k < .76 ? 'totem' : 'pinwheel', L.decor);
      for (let x = Math.max(-460, p.X[0] + 16); x < last - 12; x += R.range(20, 64)) put(x, (steep, k) => steep ? (k < .6 ? 'tuft' : 'daisy') : k < .2 ? 'bush' : k < .44 ? 'daisy' : k < .66 ? 'tuft' : k < .78 ? 'rock' : k < .88 ? 'mushroom' : 'fern', L.stamps);
      for (let x = Math.max(-460, p.X[0] + 40); x < last - 30; x += R.range(90, 260)) put(x, (steep, k) => k < .5 ? 'grass' : k < .8 ? 'blooms' : 'reed', L.decor, { front: true });
      if (p.type === 'float') { for (let x = p.X[0] + 26; x < last - 20; x += R.range(22, 84)) { const q = surfacesAt(L, x).find(o => o.p === p); if (q) L.stamps.push({ type: 'vine' + R.int(0, 3), x: Math.round(x), y: Math.round(q.y), under: true, f: 1 }); } }
      else for (let x = p.X[0] + 60; x < last - 40; x += R.range(70, 190)) { const q = mainAt(L, x); if (q && !L.bridges.some(b => !b.lane && x > b.x0 - 40 && x < b.x1 + 40)) L.stamps.push({ type: R.pick(['shell', 'bones', 'crystal', 'stone', 'stone', 'roots']), x: Math.round(x), y: Math.round(q.y + R.range(60, 330)), under: true, f: R.chance(.5) ? 1 : -1 }); }
    }
    L.stamps.sort((a, b) => a.x - b.x); L.decor.sort((a, b) => a.x - b.x);
  }

  root.Level = { generate, randomSeed, cleanSeed, rng, surfacesAt, mainAt, shift, flight, MOVE, NORMAL, LOOP, TUBE, BRIDGE, open };
})(typeof module === 'object' ? module.exports : window);

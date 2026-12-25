// Everything drawn: palettes, parallax background, terrain, props and the runner. Vector shapes only, no image files.
(function () {
  const TAU = Math.PI * 2;
  const THEMES = [
    { name: 'Noon', sky: ['#0f62e0', '#46aefc', '#c4f0ff'], sun: '#fffbe0', cloud: '#ffffff', far: ['#5b8fd8', '#86b5ee'], mid: ['#2f9e54', '#5cc95a'], sea: ['#1b78e6', '#57c3ff'], near: ['#0f7a3c', '#0a5a30'], soil: ['#d9772f', '#96411a'], grass: ['#55d62b', '#1f9420', '#c8f75a'] },
    { name: 'Sunset', sky: ['#5a2a9c', '#f0587a', '#ffd08a'], sun: '#fff0a8', cloud: '#ffd9c4', far: ['#8a4aa8', '#b765b0'], mid: ['#7a3f86', '#b0567e'], sea: ['#c24b86', '#ffb27a'], near: ['#4b2a6b', '#371f55'], soil: ['#d3603f', '#7d2c3c'], grass: ['#8fd035', '#3f8a35', '#f2ee6b'] },
    { name: 'Morning', sky: ['#0a8fd0', '#49d2e8', '#dbffe0'], sun: '#ffffff', cloud: '#ffffff', far: ['#4fb0c8', '#8fdce0'], mid: ['#2fa27e', '#74cf83'], sea: ['#19a0a8', '#86ecd6'], near: ['#127a62', '#0c5c50'], soil: ['#e09a45', '#a5592b'], grass: ['#6fe03c', '#2b9d3a', '#dcff70'] },
    { name: 'Twilight', sky: ['#0d1240', '#2c3f9c', '#7f8ff0'], sun: '#fdf6d8', cloud: '#8796e6', far: ['#2b3a88', '#4152a8'], mid: ['#17506e', '#23748a'], sea: ['#1c3f9a', '#5a8cf0'], near: ['#17607a', '#0e4058'], soil: ['#a8583f', '#5c2a3c'], grass: ['#3cc95a', '#157a4a', '#9df58a'] },
  ];
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
  const oval = (g, x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); };

  // ---- pixels ------------------------------------------------------------
  // Shapes are drawn once, tiny, then hardened: no soft edges, colours snapped to the Mega Drive's 512, dark outline.
  // After that every frame is just copying small images, which keeps phones cool.
  const step = v => Math.round(Math.round(v / 36.43) * 36.43);
  const snap = hex => '#' + [1, 3, 5].map(i => step(parseInt(hex.substr(i, 2), 16)).toString(16).padStart(2, '0')).join('');
  const work = canvas(8, 8), wg = work.getContext('2d', { willReadFrequently: true });
  function pix(w, h, draw, outline, glass) {
    w = Math.ceil(w); h = Math.ceil(h); work.width = w; work.height = h; wg.save(); draw(wg); wg.restore();
    const im = wg.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!glass) d[i + 3] = d[i + 3] > 120 ? 255 : 0;
      if (d[i + 3]) { d[i] = step(d[i]); d[i + 1] = step(d[i + 1]); d[i + 2] = step(d[i + 2]); }
    }
    if (outline) {
      const solid = new Uint8Array(w * h); for (let i = 0; i < solid.length; i++) solid[i] = d[i * 4 + 3] ? 1 : 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (solid[i]) continue;
        if ((x && solid[i - 1]) || (x < w - 1 && solid[i + 1]) || (y && solid[i - w]) || (y < h - 1 && solid[i + w])) { d[i * 4] = 36; d[i * 4 + 1] = 0; d[i * 4 + 2] = 73; d[i * 4 + 3] = 255; }
      }
    }
    const c = canvas(w, h); c.getContext('2d').putImageData(im, 0, 0); return c;
  }
  const cache = new Map();
  // Draw a cached sprite with its origin at (x, y). `r` is the half-size of its box.
  function blit(g, key, r, x, y, draw, outline = true) {
    let c = cache.get(key);
    if (!c) cache.set(key, c = pix(r * 2, r * 2, q => { q.translate(r, r); draw(q); }, outline));
    g.drawImage(c, Math.round(x) - r, Math.round(y) - r);
  }

  // ---- background --------------------------------------------------------
  const TILE = 1200, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const mod = (a, n) => ((a % n) + n) % n;
  const lerp = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - k) + parseInt(b.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
  // Vertical blend through a list of colours, stepped and cross-hatched the way 16-bit skies were.
  function dither(w, h, stops, bands) {
    const c = canvas(w, h), q = c.getContext('2d'), at = k => { const s = Math.min(.9999, k) * (stops.length - 1), i = Math.floor(s); return snap(lerp(stops[i], stops[i + 1], s - i)); };
    const cols = Array.from({ length: bands + 1 }, (_, i) => at(i / bands));
    const cell = canvas(4, h), e = cell.getContext('2d');
    for (let y = 0; y < h; y++) { const f = y / h * bands, i = Math.floor(f); for (let x = 0; x < 4; x++) { e.fillStyle = cols[i + ((f - i) * 16 > BAYER[(y & 3) * 4 + x] + .5 ? 1 : 0)]; e.fillRect(x, y, 1, 1); } }
    q.fillStyle = q.createPattern(cell, 'repeat'); q.fillRect(0, 0, w, h); return c;
  }
  // A 64-tall slice of falling water that joins up with itself.
  function waterTile(w, T, R) {
    const c = canvas(w, 64), q = c.getContext('2d'), base = snap(T.sea[1]), dark = snap(lerp(T.sea[0], T.sea[1], .45)), pale = snap(lerp(T.sea[1], '#ffffff', .55));
    q.fillStyle = base; q.fillRect(0, 0, w, 64);
    for (let x = 0; x < w; x++) {
      const kind = R.next(); if (kind < .3) continue;
      q.fillStyle = kind < .55 ? dark : kind < .82 ? pale : '#ffffff';
      const n = R.int(1, 2); for (let i = 0; i < n; i++) { const y = R.int(0, 63), h = R.int(14, 40); q.fillRect(x, y, 1, h); if (y + h > 64) q.fillRect(x, 0, 1, y + h - 64); }
    }
    q.fillStyle = '#ffffff'; for (let y = 0; y < 64; y++) { const a = 1 + (y >> 2) % 3 % 2, b = 1 + (y >> 3) % 2; q.fillRect(0, y, a, 1); q.fillRect(w - b, y, b, 1); }
    return c;
  }
  function pour(g, tile, x, y0, y1, t) { for (let y = y0 - 64 + mod(t, 64); y < y1; y += 64) { const a = Math.max(0, y0 - y), b = Math.min(64, y1 - y); if (b > a) g.drawImage(tile, 0, a, tile.width, b - a, x, y + a, tile.width, b - a); } }

  class Backdrop {
    constructor(level) {
      const T = this.T = THEMES[level.theme], R = Level.rng(level.seed + '/sky');
      this.stars = level.theme === 3 && Array.from({ length: 70 }, () => [R.next(), R.next()]);
      const layer = (h, draw) => pix(TILE, h, draw);
      const ridge = waves => { const w = waves.map(([n, a]) => [n, a, R.range(0, TAU)]); return x => w.reduce((s, [n, a, p]) => s + a * Math.sin(TAU * n * x / TILE + p), 0); };
      const fill = (g, f, h, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= TILE; x += 6) g.lineTo(x, f(x)); g.lineTo(TILE, h); g.fill(); };
      const wrap = (x, r, draw) => { draw(x); if (x < r) draw(x + TILE); if (x > TILE - r) draw(x - TILE); };
      this.skyTop = snap(T.sky[0]); this.sky = dither(640, 420, T.sky, 9);

      const shade = snap(lerp(T.cloud, T.sky[1], .4));
      const bank = (n, h, lo, hi) => layer(h, g => {
        for (let i = 0; i < n; i++) {
          const y = R.range(h * .4, h - 22), s = R.range(lo, hi), puffs = Array.from({ length: 6 }, (_, j) => [(j - 2.5) * 17, R.range(-9, 3) - (2.5 - Math.abs(j - 2.5)) * 6, R.range(13, 21)]);
          wrap((i + R.range(0, .8)) * TILE / n, 90, x => {
            g.save(); g.translate(x, y); g.scale(s, s * .8);
            for (const [dy, c] of [[4, shade], [-2, T.cloud]]) { g.fillStyle = c; g.beginPath(); for (const [a, b, r] of puffs) { g.moveTo(a + r, b + dy); g.arc(a, b + dy, r, 0, TAU); } g.fill(); g.beginPath(); g.roundRect(-58, -9 + dy, 116, 20, 9); g.fill(); }
            g.restore();
          });
        }
      });
      this.clouds = [[bank(6, 110, .9, 1.4), .16, .3, 262], [bank(9, 70, .5, .8), .1, .18, 168], [bank(14, 44, .26, .42), .07, .1, 118]];
      this.far = layer(170, g => {
        const f = ridge([[3, 24], [7, 14], [13, 7]]); fill(g, x => 56 + f(x), 170, T.far[1]);
        g.fillStyle = snap(lerp(T.far[1], '#ffffff', .5)); for (let x = 0; x < TILE; x += 2) { const y = 56 + f(x); if (y < 46) g.fillRect(x, y, 2, Math.min(14, (46 - y) * .7 + (x >> 2) % 3 * 2)); }     // snow
        const f2 = ridge([[4, 18], [9, 10], [21, 4]]); fill(g, x => 100 + f2(x), 170, T.far[0]);
        g.fillStyle = snap(lerp(T.far[0], T.far[1], .5)); for (let i = 0; i < 70; i++) { const x = i * TILE / 70, y = 108 + f2(x); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 12, y + 34); g.lineTo(x - 3, y + 34); g.fill(); }
      });
      this.pours = [];
      this.mid = layer(130, g => {
        const f = ridge([[4, 16], [9, 9]]), top = x => 44 + f(x);
        fill(g, top, 130, T.mid[0]);
        g.save(); g.beginPath(); g.moveTo(0, 130); for (let x = 0; x <= TILE; x += 6) g.lineTo(x, top(x)); g.lineTo(TILE, 130); g.clip();
        const rock = snap(lerp(T.mid[0], T.soil[1], .55)); g.fillStyle = rock; for (let i = 0; i < 26; i++) { const x = i * TILE / 26 + R.range(-10, 10), y = top(x) + R.range(26, 44); wrap(x, 30, q => { g.beginPath(); g.moveTo(q - 20, y + 60); g.lineTo(q - 12, y); g.lineTo(q + 10, y - 5); g.lineTo(q + 20, y + 60); g.fill(); }); }
        g.fillStyle = T.mid[1]; for (let i = 0; i < 60; i++) { const x = i * TILE / 60, y = top(x) + R.range(0, 26), rx = R.range(10, 22), ry = R.range(5, 9); wrap(x, 30, q => oval(g, q, y, rx, ry)); }
        g.restore();
        for (let i = 0; i < 8; i++) { const x = Math.round((i + R.range(.1, .9)) * TILE / 8), w = R.pick([8, 12, 20]); this.pours.push([x, w, Math.round(top(x)) + 6]); }
      });
      this.streams = Object.fromEntries([8, 12, 20].map(w => [w, waterTile(w, T, R)]));
      this.sea = layer(120, g => {
        g.drawImage(dither(TILE, 120, [T.sea[1], T.sea[0]], 6), 0, 0);
        for (let i = 0; i < 260; i++) {
          const y = Math.floor(120 * R.next() ** 1.5), w = 6 + y * .35 * R.range(.5, 1.6), c = R.pick([snap(lerp(T.sea[1], '#ffffff', .5)), '#ffffff', snap(T.sea[1])]);
          wrap(Math.round(R.range(0, TILE)), 60, x => { g.fillStyle = c; g.fillRect(x, y, w, 1 + y / 70); });
        }
      });
      this.near = layer(190, g => {
        const f = ridge([[5, 10], [11, 7]]), lit = snap(lerp(T.near[0], T.mid[1], .35));
        g.strokeStyle = g.fillStyle = T.near[0];
        for (let i = 0; i < 22; i++) {        // palms sticking out of the jungle
          const x = i * TILE / 22 + R.range(-16, 16), y = 96 + f(x), h = R.range(34, 66), s = R.range(-8, 8);
          wrap(x, 50, q => { g.lineWidth = 3; g.beginPath(); g.moveTo(q, y); g.quadraticCurveTo(q + s * .2, y - h * .6, q + s, y - h); g.stroke(); for (const a of [-2.9, -2.2, -1.2, -.4, .1]) { g.beginPath(); g.moveTo(q + s, y - h); g.quadraticCurveTo(q + s + Math.cos(a) * 12, y - h - 9, q + s + Math.cos(a) * 22, y - h + 8 + Math.sin(a) * 4); g.quadraticCurveTo(q + s + Math.cos(a) * 11, y - h - 2, q + s, y - h + 3); g.fill(); } });
        }
        for (let i = 0; i < 80; i++) { const x = i * TILE / 80, y = 96 + f(x), r = R.range(12, 24); g.fillStyle = T.near[0]; wrap(x, 30, q => oval(g, q, y, r, r)); if (i % 2) { g.fillStyle = lit; wrap(x, 30, q => oval(g, q - 3, y - r * .45, r * .5, r * .28)); } }
        fill(g, x => 98 + f(x), 190, T.near[0]);
        g.fillStyle = T.near[1]; for (let i = 0; i < 60; i++) { const x = i * TILE / 60, y = 140 + f(x) * .5; wrap(x, 30, q => oval(g, q, y, 22, 14)); } g.fillRect(0, 142, TILE, 48);
      });
      // Deeper in the trees: trunks, leaves and pools of light, for the space under the hills.
      const deep = snap(lerp(T.near[1], '#100828', .3)), trunk = snap(lerp(T.near[1], T.near[0], .75)), glow = snap(lerp(T.near[0], T.mid[0], .5));
      this.under = layer(300, g => {
        const f = ridge([[4, 12], [9, 9], [15, 5]]); g.fillStyle = deep; for (let i = 0; i < 70; i++) { const x = i * TILE / 70, r = R.range(14, 30); wrap(x, 34, q => oval(g, q, 44 + f(x), r, r * .8)); } fill(g, x => 48 + f(x), 300, deep);
        for (let i = 0; i < 15; i++) {
          const x = (i + R.range(.1, .8)) * TILE / 15, w = R.range(7, 15), y = 58 + f(x), lean = R.range(-14, 14); g.fillStyle = g.strokeStyle = trunk;
          wrap(x, 70, q => { g.beginPath(); g.moveTo(q + lean, y); g.lineTo(q + lean + w * .6, y); g.quadraticCurveTo(q + w * .8, y + 110, q + w * 1.6, 300); g.lineTo(q - w * .6, 300); g.quadraticCurveTo(q, y + 110, q + lean, y); g.fill(); for (const [a, l] of [[-2.6, 46], [-1.9, 38], [-1, 38], [-.4, 46], [.2, 34], [2.9, 34]]) { const X = q + lean + w * .3; g.beginPath(); g.moveTo(X, y); g.quadraticCurveTo(X + Math.cos(a) * l * .5, y + Math.sin(a) * l * .8 - 10, X + Math.cos(a) * l, y + Math.sin(a) * l * .5 + 14); g.quadraticCurveTo(X + Math.cos(a) * l * .5, y + Math.sin(a) * l * .5 + 2, X, y + 6); g.fill(); } });
        }
        for (let i = 0; i < 34; i++) { const x = i * TILE / 34 + R.range(-12, 12), y = R.range(150, 280), s = R.range(.6, 1.3); wrap(x, 40, q => { g.fillStyle = i % 4 ? trunk : glow; for (const a of [-2.7, -2.1, -1.57, -1, -.45]) { g.beginPath(); g.moveTo(q, y); g.quadraticCurveTo(q + Math.cos(a) * 12 * s, y + Math.sin(a) * 26 * s, q + Math.cos(a) * 26 * s, y + Math.sin(a) * 20 * s); g.quadraticCurveTo(q + Math.cos(a) * 10 * s, y + Math.sin(a) * 12 * s, q, y); g.fill(); } }); }
      });
      this.floor = deep;
      this.sun = pix(80, 80, g => { g.fillStyle = T.sun; oval(g, 40, 40, 22, 22); });
      // Plants right in front of the camera: they whip past faster than the ground does.
      const ink = snap(lerp(T.near[1], '#100828', .45)), ink2 = snap(lerp(T.near[0], '#100828', .15));
      const plants = (H, few, tuft, leaf) => layer(H, g => {
        for (let i = 0; i < 46; i++) {
          const x = i * TILE / 46 + R.range(-14, 14), big = R.chance(few), h = big ? R.range(...tuft) : R.range(...leaf), c = i % 3 ? ink : ink2;
          wrap(x, 60, q => {
            g.fillStyle = c; for (let j = -3; j <= 3; j++) { const lean = j * (big ? 13 : 8), tall = h * (1 - Math.abs(j) * .16); g.beginPath(); g.moveTo(q + j * 3 - 5, H); g.quadraticCurveTo(q + j * 3 + lean * .2 - 3, H - tall * .6, q + j * 3 + lean, H - tall); g.quadraticCurveTo(q + j * 3 + lean * .4 + 6, H - tall * .5, q + j * 3 + 6, H); g.fill(); }
          });
        }
        g.fillStyle = ink; g.fillRect(0, H - 6, TILE, 6);
      });
      this.fore = plants(80, .24, [50, 78], [18, 40]); this.foreLow = plants(34, .3, [24, 32], [10, 20]);
    }
    free() { for (const c of [this.sky, this.far, this.mid, this.sea, this.near, this.under, this.sun, this.fore, this.foreLow, ...this.clouds.map(c => c[0]), ...Object.values(this.streams)]) c.width = 0; }
    strip(g, c, x, y, W, sy = 0, h = c.height) { const w = c.width; x = -mod(Math.round(x), w); for (; x < W; x += w) g.drawImage(c, 0, sy, w, h, x, y, w, h); }
    // `down` runs from 0 at the top of the level to 1 at the bottom.
    draw(g, camX, t, W, H, down) {
      const { T } = this, hy = Math.round(H * (H > W ? .44 : .5) + (H > W ? 60 : 24) * (.5 - down));
      if (hy > 420) { g.fillStyle = this.skyTop; g.fillRect(0, 0, W, hy - 419); }
      this.strip(g, this.sky, 0, hy - 420, W);
      if (this.stars) { g.fillStyle = '#fff'; for (let i = 0; i < 70; i++) if ((t >> 4) + i & 7) { const [x, y] = this.stars[i]; g.fillRect(x * W | 0, y * hy * .62 | 0, i % 9 ? 1 : 2, i % 9 ? 1 : 2); } }
      g.drawImage(this.sun, Math.round(W * .74) - 40, Math.round(hy * .36) - 40);
      for (const [c, k, drift, up] of this.clouds) this.strip(g, c, camX * k + t * drift, hy - up, W);
      this.strip(g, this.far, camX * .14, hy - 132, W);
      const mx = mod(Math.round(camX * .26), TILE); this.strip(g, this.mid, mx, hy - 98, W);
      for (const [x, w, y] of this.pours) for (const o of [0, TILE]) { const X = x - mx + o; if (X > -20 && X < W + 20) pour(g, this.streams[w], X - (w >> 1), hy - 98 + y, hy + 26, t * 2); }
      // The lake slides in rows, nearer rows faster.
      for (let i = 0; i < 24; i++) this.strip(g, this.sea, camX * (.27 + .013 * i) + Math.sin(t * .03 + i) * 2, hy + 24 + i * 5, W, i * 5, 5);
      this.strip(g, this.near, camX * .56, hy + 44, W);
      this.strip(g, this.under, camX * .7, hy + 168, W); if (hy + 468 < H) { g.fillStyle = this.floor; g.fillRect(0, hy + 468, W, H); }
    }
    front(g, camX, W, H) { const c = H > W ? this.fore : this.foreLow; this.strip(g, c, camX * 1.7, H - c.height + 6, W); }
  }

  // ---- terrain: baked column by column into 256-wide strips, a little each frame, a few kept at a time ----
  const CHUNK = 256, DEPTH = 500, HEAD = 46, FRINGE = [9, 10, 12, 13, 13, 12, 10, 9, 8, 9, 11, 14, 15, 14, 11, 9, 8, 8, 10, 12, 12, 10, 8, 9, 11, 13, 14, 13, 12, 10, 9, 8];
  const KNOBS = [0, 2, 4, 5, 6, 6, 5, 4, 2, 0, 1, 3, 4, 4, 3, 1, 0, 3, 5, 7, 8, 8, 7, 5, 3, 1, 0, 2, 3, 3, 2, 1], LAKE = 150;
  function offsetPoint(p, i, d) { return [p.X[i] - Math.sin(p.A[i]) * d, p.Y[i] + Math.cos(p.A[i]) * d]; }

  class Terrain {
    constructor(L) {
      const T = THEMES[L.theme], R = Level.rng(L.seed + '/land'); this.T = T; this.L = L; this.live = new Map(); this.sprites = new Map(); this.dark = snap('#240040');
      const soil = (a, b, hi, lo) => {
        const one = pix(64, 64, g => {
          for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
            const lit = (i + j) % 2 === 0, x = i * 32, y = j * 32;
            g.fillStyle = lit ? a : b; g.fillRect(x, y, 32, 32);
            g.fillStyle = lit ? hi : 'rgba(0,0,0,.22)'; g.fillRect(x, y, 32, 3); g.fillRect(x, y, 3, 32);
            g.fillStyle = lit ? 'rgba(80,20,0,.3)' : lo; g.fillRect(x + 3, y + 29, 29, 3); g.fillRect(x + 29, y + 3, 3, 29);
            g.fillRect(x + 20, y + 17, 6, 6); g.fillRect(x + 8, y + 9, 5, 5); g.fillRect(x + 12, y + 21, 3, 3);
          }
        });
        const c = canvas(64, 1088), q = c.getContext('2d'); for (let y = 0; y < 1088; y += 64) q.drawImage(one, 0, y); return c;
      };
      const far = c => snap(lerp(lerp(c, T.near[1], .45), '#180838', .32));
      this.soil = soil(T.soil[0], T.soil[1], 'rgba(255,240,190,.32)', 'rgba(255,220,170,.14)');
      this.back = soil(far(T.soil[0]), far(T.soil[1]), 'rgba(255,255,255,.08)', 'rgba(255,255,255,.04)');
      const [mid, low, hi] = T.grass.map(snap), bank = (cols, over) => { const c = canvas(32, 22), q = c.getContext('2d'); for (let x = 0; x < 32; x++) { const f = FRINGE[x]; q.fillStyle = over; q.fillRect(x, f + 2, 1, 3); q.fillStyle = cols[2]; q.fillRect(x, 7, 1, f - 5); q.fillStyle = cols[1]; q.fillRect(x, 3, 1, 5); q.fillStyle = cols[0]; q.fillRect(x, 1, 1, 2); } return c; };
      this.grass = bank([hi, mid, low], 'rgba(36,0,36,.35)'); this.backGrass = bank([mid, low, T.near[0]].map(far), 'rgba(0,0,0,.3)');
      // Ground darkens with depth, hatched between steps.
      this.shade = canvas(4, DEPTH); { const q = this.shade.getContext('2d'); for (let y = 0; y < DEPTH; y++) for (let x = 0; x < 4; x++) { const f = Math.max(0, y - 40) / (DEPTH - 40) * 5, i = Math.floor(f), k = i + ((f - i) * 16 > BAYER[(y & 3) * 4 + x] ? 1 : 0); q.fillStyle = `rgba(30,4,56,${k * .17})`; q.fillRect(x, y, 1, 1); } }
      this.lake = canvas(64, LAKE); { const q = this.lake.getContext('2d'); q.drawImage(dither(64, LAKE, [T.sea[1], T.sea[0], lerp(T.sea[0], '#100840', .55)], 7), 0, 0); q.fillStyle = '#fff'; q.fillRect(0, 0, 64, 2); }
      this.tiles = new Map(); this.water = w => { let c = this.tiles.get(w); if (!c) this.tiles.set(w, c = waterTile(w, T, R)); return c; };
      this.blue = snap(T.sea[1]); this.pale = snap(lerp(T.sea[1], '#ffffff', .6));
      // Height of every path at every pixel, worked out once.
      this.solid = [];
      for (const p of L.paths) {
        if (p.crumble) continue;
        const x0 = Math.round(p.X[0]), x1 = Math.round(p.X[p.X.length - 1]), ys = new Int16Array(x1 - x0 + 1).fill(-32768);
        for (let i = 0; i < p.X.length - 1; i++) { if (Level.open(p.K[i]) || Level.open(p.K[i + 1]) || p.X[i + 1] <= p.X[i]) continue; const a = p.X[i], b = p.X[i + 1]; for (let x = Math.ceil(a - .5); x + .5 < b + .5 && x <= x1; x++) ys[x - x0] = Math.round(p.Y[i] + (p.Y[i + 1] - p.Y[i]) * Math.min(1, Math.max(0, (x - a) / (b - a)))); }
        this.solid.push({ p, x0, x1, ys, main: p.type === 'main' });
      }
      this.solid.sort((a, b) => b.main - a.main);
    }
    begin(n) {
      const x = n * CHUNK, e = x + CHUNK, L = this.L, near = o => o.x1 > x && o.x0 < e;
      const c = { x, col: 0, list: this.solid.filter(near), hills: L.hills.filter(near), caves: L.caves.filter(near), pillars: L.pillars.filter(o => o.x + o.w > x && o.x < e), bridges: L.bridges.filter(o => !o.lane && near(o)) };
      let a = Infinity, b = -Infinity, u = Infinity, v = -Infinity; const see = (y0, y1) => { u = Math.min(u, y0); v = Math.max(v, y1); };
      for (const s of c.list) for (let i = Math.max(0, x - s.x0); i <= s.x1 - s.x0 && s.x0 + i < e; i++) if (s.ys[i] > -32768) { a = Math.min(a, s.ys[i]); b = Math.max(b, s.ys[i] + (s.main ? DEPTH : 96)); }
      for (const o of [...c.hills, ...c.caves]) for (let i = Math.max(0, (x - o.x0) / 8 - 1 | 0); i < o.top.length && o.x0 + i * 8 <= e + 8; i++) see(o.top[i] - 4, o.bot[i]);
      for (const o of c.pillars) see(o.y0, o.y1);
      const make = (y0, y1) => { if (!(y1 > y0)) return null; const img = canvas(CHUNK, y1 - y0), g = img.getContext('2d'); g.translate(-x, -y0); return { img, g, y: y0, end: y1 }; };
      c.front = make(Math.floor(a) - HEAD, Math.ceil(b)); c.behind = make(Math.floor(u), Math.ceil(v));
      if (c.front) this.stamp(c, false);
      return c;
    }
    stamp(c, under) { for (const s of this.L.stamps) { if (s.x < c.x - 44) continue; if (s.x > c.x + CHUNK + 44) break; if (!!s.under === under) stampOf(c.front.g, s); } }
    column(g, tile, x, y, h) { if (h > 0) { const s = mod(y, 64); g.drawImage(tile, x & 63, s, 1, Math.min(h, 1024), x, y, 1, Math.min(h, 1024)); } }
    build(c, cols) {
      const stop = Math.min(CHUNK, c.col + cols), at = (o, list, x) => { const f = (x - o.x0) / 8, i = Math.floor(f); return Math.round(list[i] + ((list[i + 1] ?? list[i]) - list[i]) * (f - i)); };
      for (; c.col < stop; c.col++) {
        const x = c.x + c.col;
        if (c.behind) {
          const g = c.behind.g;
          for (const o of c.hills) if (x >= o.x0 && x < o.x1) { const y = at(o, o.top, x); this.column(g, this.back, x, y, at(o, o.bot, x) - y); g.drawImage(this.backGrass, x & 31, 0, 1, 22, x, y - 1, 1, 22); }
          for (const o of c.pillars) if (x >= o.x && x < o.x + o.w) { const i = x - o.x, e = i < 2 || i >= o.w - 2; this.column(g, this.back, x, o.y0, o.y1 - o.y0); if (e) { g.fillStyle = this.dark; g.fillRect(x, o.y0, 1, o.y1 - o.y0); } else if (i < 7) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x, o.y0, 1, o.y1 - o.y0); } }
          for (const o of c.caves) if (x >= o.x0 && x < o.x1) {
            // Back wall with arched openings you can see the sky through.
            const y0 = at(o, o.top, x), y1 = at(o, o.bot, x), k = mod(x - o.x0, 184) - 92, room = Math.abs(k) < 50 && x - k - 70 > o.x0 && x - k + 70 < o.x1, a = y0 + 52 + Math.round(34 * (1 - Math.sqrt(Math.max(0, 1 - (k / 50) ** 2)))), b = y1 - 62;
            if (!room || b < a) this.column(g, this.back, x, y0, y1 - y0); else { this.column(g, this.back, x, y0, a - y0); this.column(g, this.back, x, b, y1 - b); g.fillStyle = this.dark; g.fillRect(x, a - 3, 1, 3); g.fillRect(x, b, 1, 2); if (Math.abs(k) > 47) g.fillRect(x, a, 1, b - a); }
            g.fillStyle = 'rgba(20,4,44,.4)'; g.fillRect(x, y0, 1, Math.min(room ? a - y0 : 40, 40));
          }
        }
        if (!c.front) continue;
        const g = c.front.g;
        for (const s of c.list) {
          const i = x - s.x0; if (i < 0 || i > s.x1 - s.x0) continue; const y = s.ys[i]; if (y === -32768) continue;
          if (s.main) {
            const b = c.bridges.find(o => x >= o.x0 && x < o.x1), bed = b ? LAKE * Math.min(1, .3 + Math.min(x - b.x0, b.x1 - x) / 70) ** .6 + KNOBS[x & 31] - 8 | 0 : 0, top = b ? y + 46 + bed : y;
            this.column(g, this.soil, x, top, c.front.end - top); g.drawImage(this.shade, x & 3, 0, 1, DEPTH, x, y, 1, DEPTH);
            if (c.front.end > y + DEPTH) { g.fillStyle = 'rgba(30,4,56,.85)'; g.fillRect(x, y + DEPTH, 1, c.front.end - y - DEPTH); }
            const edge = s.x1 - x; if (!s.p.wall && s.x1 < this.L.end - 60 && edge < 5) { g.fillStyle = edge < 2 ? this.dark : 'rgba(30,4,56,.4)'; g.fillRect(x, y, 1, c.front.end - y); }
            if (b) { g.drawImage(this.lake, x & 63, 0, 1, bed, x, y + 46, 1, bed); g.fillStyle = this.dark; g.fillRect(x, y + 46 + bed, 1, 2); } else g.drawImage(this.grass, x & 31, 0, 1, 22, x, y - 2, 1, 22);
          } else {
            const e = Math.min(i, s.x1 - s.x0 - i), thin = s.p.thin, h = thin ? 17 + KNOBS[x & 31] / 2 + Math.min(4, e / 3) | 0 : Math.round(20 + 28 * Math.min(1, e / 70) ** .6 + KNOBS[x & 31] + 5 * Math.sin(x / 53));
            this.column(g, this.soil, x, y, h); g.fillStyle = 'rgba(30,4,56,.34)'; g.fillRect(x, y + h - (thin ? 5 : 13), 1, thin ? 5 : 13); g.fillStyle = 'rgba(30,4,56,.4)'; g.fillRect(x, y + h - 5, 1, 5);
            g.fillStyle = this.dark; g.fillRect(x, y + h, 1, 2); if (e < 2) g.fillRect(x, y, 1, h);
            g.drawImage(this.grass, x & 31, 0, 1, 22, x, y - 2, 1, 22);
          }
        }
      }
      if (c.col === CHUNK && !c.done) { if (c.front) { this.stamp(c, true); c.front.g = null; } if (c.behind) c.behind.g = null; c.done = true; }
    }
    chunk(n, cols = CHUNK) {
      let c = this.live.get(n); if (!c) c = this.begin(n);
      this.live.delete(n); this.live.set(n, c); if (!c.done) this.build(c, cols);
      if (this.live.size > 7) { const [k, old] = this.live.entries().next().value; for (const s of [old.front, old.behind]) if (s) s.img.width = 0; this.live.delete(k); }
      return c;
    }
    // Called first each frame: finish what's on screen, and start on what's coming.
    prepare(x0, x1, dir) {
      const a = Math.floor(x0 / CHUNK), b = Math.floor(x1 / CHUNK); this.seen = []; for (let n = a; n <= b; n++) this.seen.push(this.chunk(n));
      const next = dir < 0 ? [a - 1] : [b + 1, b + 2]; for (const n of next) { const c = this.live.get(n); if (!c || !c.done) { this.chunk(n, 24); break; } }
    }
    drawBack(g) { for (const c of this.seen) if (c.behind) g.drawImage(c.behind.img, c.x, c.behind.y); }
    drawFront(g, x0, x1, y1, crumbling) {
      for (const c of this.seen) { if (!c.front) continue; g.drawImage(c.front.img, c.x, c.front.y); if (c.front.end < y1) { g.fillStyle = this.dark; g.fillRect(c.x, c.front.end, CHUNK, y1 - c.front.end); } }
      for (const p of this.L.paths) {
        if (!p.crumble || p.X[p.X.length - 1] < x0 || p.X[0] > x1) continue;
        const c = this.ledge(p), t = crumbling.get(p) || 0;
        if (t < 34) { g.drawImage(c.img, c.x + (t ? (t >> 1 & 1) : 0), c.y); continue; }
        for (let i = 0; i * 16 < c.w; i++) { const f = t - 34 - i * 2, y = f > 0 ? Math.round(.11 * f * f) : 0; if (y < 700) g.drawImage(c.img, i * 16, 0, 16, c.h, c.x + i * 16, c.y + y, 16, c.h); }
      }
    }
    ledge(p) {
      let c = this.sprites.get(p); if (c) return c;
      const x0 = Math.round(p.X[0]), w = Math.round(p.X[p.X.length - 1]) - x0, y0 = Math.floor(p.Y[0]) - 4, h = 40, img = canvas(w, h), g = img.getContext('2d'); g.translate(-x0, -y0);
      for (let i = 0; i < w; i++) {
        const y = y0 + 4, e = Math.min(i, w - 1 - i), d = 17 + KNOBS[i & 31] / 2 + Math.min(4, e / 3) | 0, x = x0 + i;
        this.column(g, this.soil, x, y, d); g.fillStyle = this.dark; g.fillRect(x, y + d, 1, 2); if (e < 1) g.fillRect(x, y, 1, d); if (i % 28 > 19 - (i >> 3) % 4) g.fillRect(x, y + 5 + (i % 28), 1, 3);
        g.drawImage(this.grass, x & 31, 0, 1, 22, x, y - 2, 1, 22);
      }
      this.sprites.set(p, c = { img, x: x0, y: y0, w, h, far: x0 + w }); return c;
    }
    mover(g, p, t) {
      const [ox, oy] = Level.shift(p, t), x = Math.round(p.X[0] + ox), y = Math.round(p.Y[0] + oy), m = p.move;
      if (m.kind === 'swing') {
        const px = Math.round(p.X[0] + p.w / 2), py = Math.round(p.Y[0] - m.a), qx = x + p.w / 2, qy = y; g.fillStyle = '#ffdb49';
        for (let i = 1; i < 10; i++) { const X = Math.round(px + (qx - px) * i / 10), Y = Math.round(py + (qy - py) * i / 10); blit(g, 'link', 5, X, Y, q => { q.fillStyle = '#c9d4e0'; oval(q, 0, 0, 3, 3); q.fillStyle = '#6d6d92'; oval(q, 1, 1, 1.2, 1.2); }); }
        blit(g, 'peg', 10, px, py, q => { q.fillStyle = '#8d4d20'; oval(q, 0, 0, 8, 8); q.fillStyle = '#ffcf1a'; oval(q, 0, 0, 4, 4); });
      }
      let c = this.sprites.get('mover' + p.w);
      if (!c) this.sprites.set('mover' + p.w, c = { img: pix(p.w + 4, 30, q => { q.translate(2, 4); q.fillStyle = this.T.grass[2]; q.fillRect(0, 0, p.w, 3); q.fillStyle = this.T.grass[0]; q.fillRect(0, 2, p.w, 5); for (let i = 0; i < p.w; i += 16) { q.fillStyle = (i >> 4) & 1 ? '#c98544' : '#a5622c'; q.fillRect(i, 7, 16, 13); q.fillStyle = 'rgba(255,240,190,.35)'; q.fillRect(i, 7, 16, 2); } q.fillStyle = '#ffcf1a'; for (const i of [0, p.w - 7]) q.fillRect(i, 7, 7, 13); }) });
      g.drawImage(c.img, x - 2, y - 4);
    }
    // Falling water. `f.front` pours over the runner, the rest behind.
    fall(g, f, t) {
      const x = Math.round(f.x - f.w / 2); g.globalAlpha = f.front ? .74 : 1; pour(g, this.water(f.w), x, f.y0, f.y1, t * (f.front ? 6 : 4.5)); g.globalAlpha = 1;
      g.fillStyle = '#fff'; g.fillRect(x, f.y0, f.w, 2);
    }
    foam(g, f, t) { for (let i = 0, n = Math.ceil((f.w + 14) / 11); i < n; i++) { const k = (t >> 2) + i * 3, r = 5 + [0, 1, 2, 1][k & 3]; blit(g, 'foam' + r, 10, f.x - f.w / 2 - 5 + i * 11, f.y1 - 3 - [0, 2, 3, 1][(k + i) & 3], q => { q.fillStyle = '#dbffff'; oval(q, 0, 0, r, r * .8); q.fillStyle = '#ffffff'; oval(q, -1, -1, r * .7, r * .55); }, false); } }
    // Shallow running water, over the runner's feet.
    stream(g, w, x0, x1, t) {
      const a = Math.max(w.x0, x0 & ~3), b = Math.min(w.x1, x1), n = w.x1 - w.x0;
      for (let x = a; x < b; x += 4) {
        const f = (x - w.x0) / 8, i = Math.floor(f), y = w.y[i] + ((w.y[i + 1] ?? w.y[i]) - w.y[i]) * (f - i), edge = Math.min(1, (x - w.x0) / 24, (w.x1 - x) / 24), up = Math.round(y - w.deep * edge + Math.sin(x * .09 + t * .16) * 1.4);
        g.globalAlpha = .62; g.fillStyle = this.blue; g.fillRect(x, up, 4, Math.round(y) + 5 - up); g.globalAlpha = 1;
        const k = mod(x - t * 7, 88); g.fillStyle = k < 26 ? '#ffffff' : this.pale; g.fillRect(x, up, 4, 2); if (k > 40 && k < 60) { g.fillStyle = '#ffffff'; g.fillRect(x, up + 6, 4, 1); }
      }
    }
    // Glints and foam on a lake, whose body is part of the ground.
    ripples(g, b, t) { const y = b.y + 46; for (let i = 0; i < (b.x1 - b.x0) / 14; i++) { const k = (t >> 3) + i * 5, x = b.x0 + 4 + mod(i * 37 + (t >> 2), b.x1 - b.x0 - 16); g.fillStyle = i & 1 ? '#ffffff' : this.pale; if (k & 3) g.fillRect(x, y + 5 + (i * 13) % 40, 5 + i % 4 * 2, 1); } }
    tidy(x) { for (const [k, c] of this.sprites) if (c.far < x) { c.img.width = 0; this.sprites.delete(k); } }
    free() { for (const c of this.live.values()) for (const s of [c.front, c.behind]) if (s) s.img.width = 0; for (const c of [...this.sprites.values()]) c.img.width = 0; for (const c of [this.soil, this.back, this.shade, this.lake, ...this.tiles.values()]) c.width = 0; this.live.clear(); this.sprites.clear(); }
    baked(key, x, y, w, h, draw, glass) {
      let c = this.sprites.get(key); if (!c) this.sprites.set(key, c = { far: x + w, img: pix(w, h, q => { q.translate(-x, -y); draw(q); }, !glass, glass) });
      return c.img;
    }
    drawLoop(g, l, front) {
      const R = Math.round(l.r + 40), x = Math.round(l.x) - R, y = Math.round(l.y - l.r) - R;
      g.drawImage(this.baked('loop' + l.x + front, x, y, R * 2, R * 2, q => { if (front) { q.beginPath(); q.rect(l.x, l.y - 600, 300, 598); q.clip(); } this.loop(q, l, front); }), x, y);
    }
    drawTube(g, t, front) {
      const P = t.path, xs = P.X.slice(t.from, t.to + 1), ys = P.Y.slice(t.from, t.to + 1), x = Math.floor(Math.min(...xs)) - 34, y = Math.floor(Math.min(...ys)) - 50, w = Math.ceil(Math.max(...xs)) - x + 60, h = Math.ceil(Math.max(...ys)) - y + 34;
      g.drawImage(this.baked('tube' + x + front, x, y, w, h, q => this.tube(q, t, front), front), x, y);
    }
    // A log bridge, dipping under the runner's feet.
    bridge(g, b, dip) {
      for (let x = b.x0 + 8; x < b.x1; x += 16) blit(g, 'log', 10, x, b.y + 7 + dip(x), q => { q.fillStyle = '#c98544'; oval(q, 0, 0, 7.5, 7.5); q.fillStyle = '#8d4d20'; oval(q, 0, 1, 4, 4); });
      for (const x of [b.x0 - 4, b.x1 + 4]) blit(g, 'post', 20, x, b.y - 6, q => { q.fillStyle = '#8d4d20'; q.fillRect(-6, -16, 12, 32); q.fillStyle = '#c98544'; q.fillRect(-6, -16, 5, 32); q.fillStyle = '#ffe07a'; q.fillRect(-7, -18, 14, 5); });
    }
    loop(g, l, front) {
      // The half you climb is drawn over the runner on the way out, so the loop reads as a corkscrew.
      const cy = l.y - l.r, a0 = front ? -Math.PI / 2 : 0, a1 = front ? Math.PI * .44 : TAU;
      const band = (r, w, col, dash) => { g.beginPath(); g.arc(l.x, cy, r, a0, a1); g.lineWidth = w; g.strokeStyle = col; g.setLineDash(dash || []); g.stroke(); };
      g.lineCap = 'butt';
      band(l.r + 17, 34, this.T.soil[1]);
      const q = TAU * (l.r + 17) / (2 * Math.round(TAU * (l.r + 17) / 44));
      band(l.r + 11, 12, this.T.soil[0], [q * (l.r + 11) / (l.r + 17), q * (l.r + 11) / (l.r + 17)]);
      g.lineDashOffset = q * (l.r + 23) / (l.r + 17); band(l.r + 23, 12, this.T.soil[0], [q * (l.r + 23) / (l.r + 17), q * (l.r + 23) / (l.r + 17)]); g.lineDashOffset = 0;
      band(l.r + 33, 4, this.T.grass[1]); band(l.r + 5, 10, this.T.grass[1]); band(l.r + 3, 6, this.T.grass[0]); band(l.r, 2.4, this.T.grass[2]);
    }
    tube(g, t, front) {
      if (!t.shape) {
        t.shape = new Path2D(); t.bands = [];
        for (let i = t.from; i <= t.to; i++) { const q = offsetPoint(t.path, i, -17); i === t.from ? t.shape.moveTo(...q) : t.shape.lineTo(...q); if ((i - t.from) % 9 === 0 || i === t.to) t.bands.push([q, t.path.A[i]]); }
      }
      g.lineCap = 'butt'; g.lineJoin = 'round'; const st = (c, w, dx = 0, dy = 0) => { g.save(); g.translate(dx, dy); g.strokeStyle = c; g.lineWidth = w; g.stroke(t.shape); g.restore(); };
      if (!front) { st('#0b3d5c', 50); st('#1379a3', 43); return; }
      st('rgba(120,235,255,.24)', 43); st('rgba(255,255,255,.6)', 4, -4, -11); st('rgba(255,255,255,.25)', 8, 3, 10);
      for (const [[x, y], a] of t.bands) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#ff9d1c'; g.fillRect(-4, -26, 8, 52); g.fillStyle = '#ffe07a'; g.fillRect(-4, -26, 3, 52); g.restore(); }
    }
  }

  // ---- props -------------------------------------------------------------
  const PROP = {
    palm(g, d, t) {
      const sway = Math.sin(t * .025 + d.t) * 3; g.lineCap = 'round';
      for (let i = 0; i < 9; i++) { const k = i / 9; g.fillStyle = i % 2 ? '#a5622c' : '#c98544'; const w = 7 - k * 3; g.fillRect(k * k * 16 + sway * k * k - w, -i * 11 - 12, w * 2, 11.5); }
      const cx = 16 + sway, cy = -103;
      for (const [a, l] of [[-2.9, 44], [-2.3, 46], [-1.5, 36], [-.7, 46], [-.15, 44], [.35, 34], [2.8, 34]]) {
        const ex = cx + Math.cos(a) * l + sway, ey = cy + Math.sin(a) * l * .6 + 15, mx = cx + Math.cos(a) * l * .5, my = cy + Math.sin(a) * l - 9;
        g.fillStyle = a > 0 ? '#168a35' : '#2fb93f'; g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo(mx, my - 6, ex, ey); g.quadraticCurveTo(mx, my + 13, cx, cy + 4); g.fill();
      }
      g.fillStyle = '#7a3d16'; oval(g, cx - 4, cy + 5, 4.5, 4.5); oval(g, cx + 5, cy + 6, 4.5, 4.5);
    },
    sunflower(g, d, t) {
      const x = Math.sin(t * .04 + d.t) * 2; g.strokeStyle = '#1d8f2b'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0, -20, x, -40); g.stroke();
      g.fillStyle = '#2cb53a'; oval(g, 8, -14, 9, 4, -.5); oval(g, -8, -20, 9, 4, .5);
      g.save(); g.translate(x, -44); g.rotate(t * .02 + d.t); for (let i = 0; i < 10; i++) { g.rotate(TAU / 10); g.fillStyle = i % 2 ? '#ffd21f' : '#ffb000'; oval(g, 12, 0, 8, 4.4); } g.restore();
      g.fillStyle = '#7d3b12'; oval(g, x, -44, 7.5, 7.5); g.fillStyle = '#a9591f'; oval(g, x - 2, -46, 3.4, 3.4);
    },
    bush(g) { g.fillStyle = '#127a2c'; oval(g, -17, -8, 17, 14); oval(g, 18, -8, 17, 13); oval(g, 0, -13, 21, 19); g.fillStyle = '#35bb42'; oval(g, -19, -13, 10, 7); oval(g, 17, -13, 9, 6); oval(g, -3, -22, 12, 8); g.fillStyle = '#ff5d7d'; for (const [x, y] of [[-12, -9], [8, -14], [22, -7], [-1, -4]]) oval(g, x, y, 2.6, 2.6); },
    daisy(g, d) { for (const [x, h, c] of [[-9, 13, '#fff'], [2, 19, '#ff7fb0'], [12, 12, '#fff']]) { g.strokeStyle = '#1d8f2b'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, -h); g.stroke(); g.fillStyle = c; for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + d.t; oval(g, x + Math.cos(a) * 3.6, -h + Math.sin(a) * 3.6, 2.8, 2.8); } g.fillStyle = '#ffc81f'; oval(g, x, -h, 2.4, 2.4); } },
    tuft(g) { g.fillStyle = '#23a52f'; for (const [x, l] of [[-9, -5], [-4, -2], [1, 1], [6, 4], [11, 7]]) { g.beginPath(); g.moveTo(x - 3, 1); g.lineTo(x + l, -15 + Math.abs(l)); g.lineTo(x + 3, 1); g.fill(); } },
    mushroom(g) { g.fillStyle = '#fff0d2'; g.fillRect(-5, -17, 10, 18); g.fillStyle = '#ef3f56'; g.beginPath(); g.ellipse(0, -16, 18, 14, 0, Math.PI, 0); g.fill(); g.fillStyle = '#fff'; oval(g, -7, -22, 3.4, 2.8); oval(g, 6, -24, 3, 2.4); },
    totem(g, d, t) {        // three carved faces, stacked
      const face = (y, w, a, b, mood) => {
        g.fillStyle = a; g.fillRect(-w, y - 24, w * 2, 24); g.fillStyle = b; g.fillRect(-w, y - 24, 4, 24); g.fillRect(-w, y - 4, w * 2, 4); g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(w - 4, y - 24, 4, 20);
        g.fillStyle = '#fff'; g.fillRect(-w + 6, y - 19, 7, 7); g.fillRect(w - 13, y - 19, 7, 7); g.fillStyle = '#240049'; g.fillRect(-w + 9, y - 17, 4, 4); g.fillRect(w - 13, y - 17, 4, 4);
        if (mood) { g.fillRect(-6, y - 9, 12, 4); g.fillStyle = '#fff'; g.fillRect(-4, y - 9, 3, 2); g.fillRect(2, y - 9, 3, 2); } else { g.beginPath(); g.moveTo(-5, y - 10); g.lineTo(5, y - 10); g.lineTo(0, y - 4); g.fill(); }
      };
      face(1, 15, '#c98544', '#8d4d20', 1); face(-23, 14, '#e0562f', '#8f2a16', 0); face(-47, 15, '#c98544', '#8d4d20', 1);
      g.fillStyle = '#ffcf1a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 14, -40); g.lineTo(s * 32, -50); g.lineTo(s * 28, -36); g.lineTo(s * 14, -30); g.fill(); }
      g.fillStyle = '#2fb93f'; for (const [a, h] of [[-9, 12], [-4, 17], [1, 19], [6, 16], [11, 11]]) { g.beginPath(); g.moveTo(a - 4, -70); g.lineTo(a * 1.5, -70 - h); g.lineTo(a + 4, -70); g.fill(); }
    },
    pinwheel(g, d, t) {     // a tall striped flower that turns
      g.strokeStyle = '#1d8f2b'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -52); g.stroke(); g.fillStyle = '#2cb53a'; oval(g, 9, -10, 10, 4, -.6); oval(g, -9, -16, 10, 4, .6);
      g.save(); g.translate(0, -56); g.rotate(t); for (let i = 0; i < 8; i++) { g.rotate(TAU / 8); g.fillStyle = i % 2 ? '#ff5da8' : '#ffffff'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(8, -12, 17, -5); g.quadraticCurveTo(16, 2, 0, 0); g.fill(); } g.restore(); g.fillStyle = '#ffcf1a'; oval(g, 0, -56, 5, 5);
    },
    rock(g) { g.fillStyle = '#6a4f9a'; g.beginPath(); g.moveTo(-24, 1); g.lineTo(-20, -14); g.lineTo(-8, -24); g.lineTo(8, -22); g.lineTo(20, -10); g.lineTo(25, 1); g.fill(); g.fillStyle = '#9a80cc'; g.beginPath(); g.moveTo(-20, -14); g.lineTo(-8, -24); g.lineTo(8, -22); g.lineTo(2, -12); g.lineTo(-12, -8); g.fill(); g.fillStyle = '#c9b6f0'; g.fillRect(-9, -22, 10, 3); g.fillStyle = '#4a3278'; g.beginPath(); g.moveTo(8, 1); g.lineTo(12, -9); g.lineTo(20, -10); g.lineTo(25, 1); g.fill(); },
    fern(g) { g.strokeStyle = '#168a35'; g.lineCap = 'round'; for (const [a, l] of [[-2.7, 22], [-2.2, 28], [-1.6, 30], [-1, 28], [-.45, 22]]) { const ex = Math.cos(a) * l, ey = Math.sin(a) * l; g.strokeStyle = a > -1.6 ? '#35bb42' : '#168a35'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(ex * .4, ey * 1.1, ex, ey); g.stroke(); g.lineWidth = 2; for (let k = .35; k < 1; k += .2) { const x = ex * k, y = ey * (k + .16 * Math.sin(k * 3)); g.beginPath(); g.moveTo(x - 5, y - 2); g.lineTo(x, y); g.lineTo(x + 5, y - 2); g.stroke(); } } },
    grass(g) { for (const [x, l, c] of [[-13, -7, '#168a35'], [-7, -3, '#35bb42'], [-1, 1, '#168a35'], [5, 4, '#6fd84a'], [11, 8, '#168a35']]) { g.fillStyle = c; g.beginPath(); g.moveTo(x - 4, 5); g.lineTo(x + l, -14 + Math.abs(l)); g.lineTo(x + 4, 5); g.fill(); } },
    blooms(g) { PROP.grass(g); for (const [x, y, c] of [[-10, -7, '#ff5d7d'], [0, -13, '#ffffff'], [10, -6, '#ffcf1a']]) { g.fillStyle = c; for (let i = 0; i < 4; i++) oval(g, x + [3, -3, 0, 0][i], y + [0, 0, 3, -3][i], 2.4, 2.4); g.fillStyle = '#b96a00'; oval(g, x, y, 1.6, 1.6); } },
    reed(g) { for (const [x, h] of [[-6, 24], [0, 30], [7, 20]]) { g.fillStyle = '#1d8f2b'; g.fillRect(x - 1, -h, 2, h + 4); g.fillStyle = '#8d4d20'; g.beginPath(); g.roundRect(x - 2.5, -h - 6, 5, 12, 2.5); g.fill(); } },
    post(g) { g.fillStyle = '#8d4d20'; g.fillRect(-4, -92, 8, 94); g.fillStyle = '#c98544'; g.fillRect(-4, -92, 3, 94); g.fillStyle = '#ffcf1a'; oval(g, 0, -95, 6, 6); g.fillStyle = '#ff5a1f'; g.beginPath(); g.moveTo(4, -88); g.lineTo(40, -78); g.lineTo(4, -64); g.fill(); g.fillStyle = '#ffcf1a'; g.beginPath(); g.moveTo(4, -80); g.lineTo(26, -77); g.lineTo(4, -72); g.fill(); },
    vine0(g) { vine(g, 30, 4); }, vine1(g) { vine(g, 48, 6); }, vine2(g) { vine(g, 18, 3); }, vine3(g) { vine(g, 38, 3); g.fillStyle = '#ff5da8'; oval(g, 0, 40, 4.5, 4); g.fillStyle = '#ffcf1a'; oval(g, 0, 41, 1.8, 1.8); },
    shell(g) { g.fillStyle = '#ecd2a4'; oval(g, 0, 0, 11, 11); g.strokeStyle = '#a06a3c'; g.lineWidth = 2.4; g.beginPath(); for (let a = 0; a < 13; a += .3) g.lineTo(Math.cos(a) * (10 - a * .75), Math.sin(a) * (10 - a * .75)); g.stroke(); },
    bones(g) { g.fillStyle = '#f2e6cf'; g.save(); g.rotate(-.4); g.fillRect(-11, -2, 22, 5); for (const s of [-1, 1]) { oval(g, s * 12, -3, 4, 4); oval(g, s * 12, 4, 4, 4); } g.restore(); },
    crystal(g) { for (const [x, h, a, c, d] of [[-8, 15, -.45, '#8f5cff', '#c9a8ff'], [8, 14, .45, '#8f5cff', '#c9a8ff'], [0, 22, 0, '#b07cff', '#ecdcff']]) { g.save(); g.translate(x * .5, 8); g.rotate(a); g.fillStyle = c; g.beginPath(); g.moveTo(-5, 0); g.lineTo(-5, -h + 5); g.lineTo(0, -h); g.lineTo(5, -h + 5); g.lineTo(5, 0); g.fill(); g.fillStyle = d; g.fillRect(-4, -h + 5, 3, h - 6); g.restore(); } },
    stone(g) { g.fillStyle = '#8a7a9a'; oval(g, 0, 0, 13, 9); g.fillStyle = '#b9aac6'; oval(g, -3, -3, 7, 4); },
    roots(g) { g.strokeStyle = '#ecb46c'; g.lineCap = 'round'; for (const [x, y, w] of [[-14, 18, 3], [2, 24, 4], [16, 14, 3]]) { g.lineWidth = w; g.beginPath(); g.moveTo(0, -14); g.quadraticCurveTo(x, -4, x, y); g.stroke(); } },
  };
  function vine(g, h, n) { g.strokeStyle = '#168a35'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, -4); g.quadraticCurveTo(4, h * .5, 0, h); g.stroke(); for (let i = 0; i < n; i++) { const y = 3 + i * (h - 4) / n; g.fillStyle = i % 2 ? '#35bb42' : '#1f9a36'; oval(g, i % 2 ? 5 : -4, y, 5, 3, i % 2 ? .5 : -.5); } }
  const SIZE = { palm: 124, sunflower: 62, totem: 96, pinwheel: 78, post: 104, fern: 38, grass: 24, blooms: 24, reed: 40, vine0: 54, vine1: 58, vine2: 40, vine3: 52 };
  function decor(g, d, t) {
    const n = d.type === 'sunflower' || d.type === 'pinwheel' ? (t >> 3) % 4 : d.type === 'palm' ? (t >> 5) % 2 : 0;
    blit(g, d.type + n + d.f, SIZE[d.type] || 34, d.x, d.y + 2, q => { q.scale(d.f, 1); PROP[d.type](q, { t: 0 }, d.type === 'sunflower' ? n * 7.85 : d.type === 'pinwheel' ? n * TAU / 16 : n * 60); });
  }
  // Same sprites, copied into the ground while it's being built. Vines hang from the underside of a slab.
  const stampOf = (g, s) => decor(g, s.type.startsWith('vine') ? { ...s, y: s.y + 34 } : s, 0);

  function ring(g, x, y, t) { const n = (t >> 3) % 4; blit(g, 'ring' + n, 12, x, y, q => ringShape(q, 0, 0, [7.6, 5.4, 1.4, 5.4][n])); }
  function ringShape(g, x, y, w) {
    g.lineWidth = 4.6; g.strokeStyle = '#b96a00'; g.beginPath(); g.ellipse(x, y + .8, w, 8.6, 0, 0, TAU); g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#ffcf1a'; g.beginPath(); g.ellipse(x, y, w, 8.6, 0, 0, TAU); g.stroke();
    g.lineWidth = 1.4; g.strokeStyle = '#fffbd0'; g.beginPath(); g.ellipse(x, y, w, 8.6, 0, 3.4, 4.7); g.stroke();
  }
  function gemShape(g, x, y, t) {
    y += Math.sin(t * .06) * 4; g.save(); g.translate(x, y); g.globalAlpha = .25; g.fillStyle = '#aefcff'; oval(g, 0, 0, 25 + Math.sin(t * .1) * 3, 25 + Math.sin(t * .1) * 3); g.globalAlpha = 1;
    const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.fill(); };
    poly('#0a8f9c', [-15, -5], [-8, -14], [8, -14], [15, -5], [0, 16]); poly('#4df0e6', [-15, -5], [-8, -14], [-5, -5], [0, 16]); poly('#c9fffb', [-8, -14], [8, -14], [5, -5], [-5, -5]); poly('#20c4c9', [-5, -5], [5, -5], [0, 16]); g.restore();
  }
  function springShape(g, s) {
    const up = s.t > 12 ? 16 : 0; g.save(); g.translate(s.x, s.y); g.strokeStyle = '#8b98a8'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 4; i++) g.lineTo(i % 2 ? 9 : -9, -4 - (8 + up) * i / 4); g.stroke();
    g.fillStyle = '#5a6675'; g.fillRect(-17, -5, 34, 6); g.fillStyle = '#c21a2c'; g.beginPath(); g.roundRect(-18, -19 - up, 36, 9, 4); g.fill(); g.fillStyle = '#ff5f5f'; g.beginPath(); g.roundRect(-16, -19 - up, 32, 4, 2); g.fill(); g.restore();
  }
  function boxShape(g, b, t) {
    g.save(); g.translate(b.x, b.y);
    if (b.got) { g.fillStyle = '#5a6675'; g.beginPath(); g.roundRect(-14, -7, 28, 8, 3); g.fill(); g.restore(); return; }
    g.fillStyle = '#23304a'; g.beginPath(); g.roundRect(-16, -33, 32, 34, 6); g.fill(); g.fillStyle = '#c9d4e0'; g.beginPath(); g.roundRect(-14, -31, 28, 28, 5); g.fill();
    g.fillStyle = b.type === 'rings' ? '#1b4fb8' : b.type === 'shoes' ? '#7d1238' : '#0f6a55'; g.beginPath(); g.roundRect(-11, -28, 22, 21, 3); g.fill();
    g.translate(0, -17.5);
    if (b.type === 'rings') { g.lineWidth = 3; g.strokeStyle = '#ffcf1a'; g.beginPath(); g.arc(0, 0, 5.8, 0, TAU); g.stroke(); }
    else if (b.type === 'shoes') { g.fillStyle = BOOT; g.beginPath(); g.moveTo(-7, -6); g.lineTo(-1, -6); g.lineTo(1, -1); g.quadraticCurveTo(8, 0, 8, 4); g.lineTo(-7, 4); g.fill(); g.fillStyle = '#fff'; g.fillRect(-7, 4, 15, 2.4); }
    else { g.fillStyle = '#8ffcf4'; g.beginPath(); g.moveTo(0, -8); g.lineTo(7, -5); g.quadraticCurveTo(7, 4, 0, 8); g.quadraticCurveTo(-7, 4, -7, -5); g.fill(); }
    if (t % 40 < 4) { g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(-11, -10.5, 22, 21); }
    g.restore();
  }
  function shield(g, x, y, t) { const r = 27 + Math.sin(t * .3); g.fillStyle = 'rgba(120,240,255,.2)'; oval(g, x, y, r, r); g.strokeStyle = 'rgba(190,255,250,.85)'; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, r, t * .15, t * .15 + 4.4); g.stroke(); }
  function foeShape(g, f, t) {
    g.save(); g.translate(f.x, f.y);
    if (f.type === 'crawler') {
      g.rotate(f.a || 0); g.scale(-f.dir, 1);
      g.fillStyle = '#2b3140'; for (const o of [-10, 0, 10]) oval(g, o + Math.sin(t * .3 + o) * 2, 10, 4.5, 3.4);
      g.fillStyle = '#c4312f'; g.beginPath(); g.ellipse(0, 7, 19, 21, 0, Math.PI, 0); g.fill(); g.fillStyle = '#ff6a4d'; g.beginPath(); g.ellipse(2, 0, 12, 11, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#7f1724'; g.fillRect(-19, 5, 38, 4); g.fillStyle = '#dfe7ef'; g.beginPath(); g.ellipse(-14, 2, 8, 8, 0, 0, TAU); g.fill(); g.fillStyle = '#16202e'; oval(g, -17, 2, 3, 4);
      g.strokeStyle = '#2b3140'; g.lineWidth = 2; g.beginPath(); g.moveTo(-14, -5); g.lineTo(-19, -14); g.stroke(); g.fillStyle = '#ffd21f'; oval(g, -19, -15, 2.6, 2.6);
    } else if (f.type === 'fish') {
      g.rotate(f.up ? -1.35 : 1.35);
      g.fillStyle = '#b01f4a'; g.beginPath(); g.moveTo(-12, 0); g.lineTo(-24, -10 + Math.sin(t * .8) * 4); g.lineTo(-20, 0); g.lineTo(-24, 10 + Math.sin(t * .8) * 4); g.fill();
      g.fillStyle = '#ff4f7b'; oval(g, 0, 0, 17, 11); g.fillStyle = '#ffd9c4'; oval(g, 2, 5, 12, 5); g.fillStyle = '#b01f4a'; g.beginPath(); g.moveTo(-6, -9); g.lineTo(-2, -18); g.lineTo(6, -9); g.fill();
      g.fillStyle = '#fff'; oval(g, 8, -3, 4.6, 4.6); g.fillStyle = '#16202e'; oval(g, 9.4, -3, 2.2, 2.8); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(11, 5); g.lineTo(17, 3); g.lineTo(13, 9); g.fill();
    } else {
      g.fillStyle = 'rgba(225,250,255,.75)'; const w = Math.sin(t * 1.1) * 6; oval(g, 4, -14, 5, 11 + w * .4, .5 + w * .05); oval(g, -4, -14, 5, 11 - w * .4, -.4 - w * .05);
      g.fillStyle = '#ffc21a'; oval(g, 0, 0, 17, 11); g.fillStyle = '#2b3140'; g.fillRect(-1, -11, 5, 22); g.fillRect(8, -9, 4, 18); g.beginPath(); g.moveTo(16, -4); g.lineTo(25, 0); g.lineTo(16, 4); g.fill();
      g.fillStyle = '#eef6ff'; oval(g, -10, -2, 6, 6); g.fillStyle = '#16202e'; oval(g, -12, -2, 2.6, 3.4);
    }
    g.restore();
  }
  function goalShape(g, G, spin, t) {
    g.save(); g.translate(G.x, G.y); g.fillStyle = '#5a6675'; g.fillRect(-4, -72, 8, 74); g.fillStyle = '#c9d4e0'; g.fillRect(-4, -72, 3, 74); g.translate(0, -88);
    const c = Math.cos(spin); g.scale(Math.max(.06, Math.abs(c)), 1);
    g.fillStyle = '#23304a'; g.beginPath(); g.roundRect(-39, -29, 78, 58, 12); g.fill(); g.fillStyle = c > 0 ? '#ffc21a' : '#6b3fd6'; g.beginPath(); g.roundRect(-34, -24, 68, 48, 8); g.fill();
    if (c > 0) { g.fillStyle = '#23304a'; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(-30 + i * 10, -20 + j * 10, 10, 10); }
    else { g.translate(0, 21); g.scale(.92, .92); runner(g, { mode: 'idle', t, speed: 0, cheer: true }); }
    g.restore();
  }

  const gem = (g, x, y, t) => blit(g, 'gem', 20, x, y + Math.sin(t * .06) * 4, q => gemShape(q, 0, 0, 0));
  const spring = (g, s) => { const up = s.t > 12; blit(g, 'spring' + up, 42, s.x, s.y, q => springShape(q, { x: 0, y: 0, t: up ? 20 : 0 })); };
  const box = (g, b, t) => { const lit = !b.got && t % 40 < 4; blit(g, 'box' + b.type + !!b.got + lit, 38, b.x, b.y, q => boxShape(q, { ...b, x: 0, y: 0 }, lit ? 0 : 9)); };
  const foe = (g, f, t) => {
    const n = (t >> 2) & 1, a = Math.round((f.a || 0) * 8) / 8;
    blit(g, f.type + n + (f.type === 'crawler' ? f.dir + '/' + a : f.up), 30, f.x, f.y, q => foeShape(q, { ...f, x: 0, y: 0, a }, n * 5));
  };
  const goal = (g, G, spin) => { const n = Math.round(spin / Math.PI * 4) & 7; blit(g, 'goal' + n, 124, G.x, G.y, q => goalShape(q, { x: 0, y: 0 }, n * Math.PI / 4, 0)); };
  const boom = (g, x, y, k) => { const n = Math.min(4, k * 5 | 0); blit(g, 'boom' + n, 28, x, y, q => { for (let i = 0; i < 7; i++) { const a = i * 2.4, d = 3 + n * 4; q.fillStyle = ['#fff', '#ffe07a', '#ff9d1c', '#c9d4e0', '#8b98a8'][(n + i % 2) % 5]; oval(q, Math.cos(a) * d, Math.sin(a) * d, 8 - n * 1.3, 8 - n * 1.3); } }, false); };

  // The runner as a sprite sheet: a few poses per action, turned in steps of 22.5 degrees.
  function hero(g, x, y, o) {
    const flat = o.mode === 'ball' || o.mode === 'rev', turn = flat || o.mode === 'air' && o.sprung ? 0 : ((Math.round(o.a / (TAU / 16)) % 16) + 16) % 16, f = o.frame;
    blit(g, `hero${o.mode}${f}/${turn}/${o.face}`, 44, x, y, q => {
      q.rotate(turn * TAU / 16); q.translate(0, 18); q.scale(o.face, 1);
      const pose = { walk: { mode: 'run', speed: 3.6, phase: f * TAU / 6, t: f * 2 }, run: { mode: 'run', speed: 9, phase: f * TAU / 4 / 1.6, t: f * 3 }, boost: { mode: 'run', speed: 14, phase: f * TAU / 4 / 1.6 + .5, t: f * 3 }, ball: { mode: 'ball', phase: f * TAU / 8 }, rev: { mode: 'rev', t: f * 1.5 } }[o.mode] || { mode: o.mode, speed: 3, t: f * 5, cheer: o.cheer };
      if (o.mode === 'duck') { q.scale(1.1, .72); pose.mode = 'idle'; }
      runner(q, pose);
    });
  }

  // ---- Dash the armadillo. Origin at the feet, facing right, about 42 units tall ---------------
  const SHELL = '#6b3fd6', SHELL2 = '#4a24a8', SHELL3 = '#a07cff', SKIN = '#ffdcb0', SKIN2 = '#eeb985', BOOT = '#ff5a1f', SCARF = '#ffd21f';
  function scarf(g, x, y, len, t, lift) {
    g.strokeStyle = SCARF; g.lineCap = 'round'; g.lineWidth = 5.5; g.beginPath(); g.moveTo(x, y);
    for (let i = 1; i <= 6; i++) { const k = i / 6; g.lineTo(x - len * k, y + (1 - lift) * 16 * k * k + Math.sin(t * .55 - i * 1.1) * 3.2 * k); } g.stroke();
  }
  function leg(g, hx, hy, fx, fy, tilt, back) {
    g.strokeStyle = back ? SKIN2 : SKIN; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(hx, hy); g.quadraticCurveTo((hx + fx) / 2 + 5, (hy + fy) / 2, fx, fy - 3); g.stroke();
    g.save(); g.translate(fx, fy); g.rotate(tilt); g.fillStyle = back ? '#c93c0c' : BOOT; g.beginPath(); g.ellipse(2.5, -3.6, 8, 4.6, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.fillRect(-4.5, -1.6, 14, 1.8); g.restore();
  }
  function ball(g, r, rot) {
    g.fillStyle = SHELL2; oval(g, 0, 0, r, r); g.save(); g.rotate(rot); g.fillStyle = SHELL; oval(g, 0, 0, r - 1.6, r - 1.6);
    g.strokeStyle = SHELL2; g.lineWidth = 2; for (const k of [.2, .52, .8]) { g.beginPath(); g.arc(r * .55, 0, r * (k + .35), 2.1, 4.2); g.stroke(); }
    g.fillStyle = SKIN; g.beginPath(); g.ellipse(r * .55, r * .08, r * .3, r * .42, .3, 0, TAU); g.fill(); g.strokeStyle = SCARF; g.lineWidth = 3.4; g.beginPath(); g.arc(0, 0, r - 4, -.9, .1); g.stroke(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.4)'; oval(g, -r * .3, -r * .45, r * .32, r * .18, -.5);
  }
  function runner(g, o) {
    const { mode, t, speed, phase = 0 } = o, fast = mode === 'run' && speed >= 6, run = mode === 'run', air = mode === 'air', hurt = mode === 'hurt', skid = mode === 'skid';
    if (mode === 'ball') { g.translate(0, -17); ball(g, 17, phase); return; }
    if (mode === 'rev') { g.translate(0, -14); g.scale(1.12, .84); ball(g, 17, t * 1.1); return; }
    const lean = speed > 12 && run ? .56 : fast ? .34 : run ? Math.min(.24, speed * .045) : skid ? -.35 : hurt ? -.5 : 0, bob = run ? Math.abs(Math.sin(phase)) * 2 : Math.sin(t * .06) * .7;
    scarf(g, -1, -27 + bob, run || air || skid ? 13 + Math.min(26, speed * 2.4) : 13, t, Math.min(1, speed / 5));
    if (fast) {          // legs blur into a wheel
      g.strokeStyle = 'rgba(255,90,31,.55)'; g.lineWidth = 8; g.beginPath(); g.ellipse(-1, -7.5, 13, 5.5, 0, 0, TAU); g.stroke();
      for (let i = 0; i < 3; i++) { const a = phase * 1.6 + i * TAU / 3; g.fillStyle = i ? BOOT : '#fff'; oval(g, -1 + Math.cos(a) * 13, -7 + Math.sin(a) * 5, 7, 4, -Math.sin(a) * .5); }
    } else {
      const f = p => [Math.sin(p) * Math.min(15, 5 + speed * 1.6), Math.min(0, -Math.cos(p) * Math.min(9, 3 + speed)), Math.sin(p) < 0 ? .5 * Math.max(0, Math.cos(p)) : -.2];
      const A = run ? f(phase) : air ? [8, -7, -.3] : skid ? [14, 0, -.15] : hurt ? [12, -8, -.6] : [5, 0, 0], B = run ? f(phase + Math.PI) : air ? [-9, 0, .7] : skid ? [3, 0, 0] : hurt ? [-4, -3, .3] : [-6, 0, 0];
      leg(g, -3, -14 + bob, B[0], B[1], B[2], true); leg(g, 0, -14 + bob, A[0], A[1], A[2], false);
    }
    g.save(); g.translate(0, -13 + bob); g.rotate(lean);
    g.fillStyle = SHELL2; g.beginPath(); g.moveTo(-10, -8); g.quadraticCurveTo(-25, -3, -29, -11); g.quadraticCurveTo(-20, 5, -7, 2); g.fill();      // tail
    g.fillStyle = SKIN; oval(g, 2, -6, 9, 11);
    g.fillStyle = SHELL2; g.beginPath(); g.ellipse(-4, -8, 13.5, 14, -.2, 1.35, 5.1); g.fill(); g.fillStyle = SHELL; g.beginPath(); g.ellipse(-4, -8.6, 11.6, 12, -.2, 1.4, 5.05); g.fill();
    g.strokeStyle = SHELL2; g.lineWidth = 1.8; for (const y of [-13, -7, -1]) { g.beginPath(); g.moveTo(-15.5, y + 1); g.quadraticCurveTo(-8, y - 1.5, -3, y + 2); g.stroke(); }
    const arm = o.cheer ? [12, -22] : run ? (fast ? [-13, -1] : [Math.cos(phase) * 9 + 3, -3]) : air ? [13, -15] : [8, -1];
    g.strokeStyle = SKIN2; g.lineWidth = 4.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(2, -10); g.quadraticCurveTo(5, -4, arm[0], arm[1]); g.stroke(); g.fillStyle = '#fff'; oval(g, arm[0], arm[1], 3.9, 3.9);
    g.strokeStyle = SCARF; g.lineWidth = 5.5; g.beginPath(); g.moveTo(-5, -15); g.quadraticCurveTo(2, -11.5, 8, -14.5); g.stroke();
    // head
    g.translate(4, -21); g.rotate(-lean * .75);
    g.fillStyle = SKIN2; g.beginPath(); g.moveTo(-6, -5); g.quadraticCurveTo(-16, -15, -13, -20); g.quadraticCurveTo(-4, -17, 0, -7); g.fill();
    g.fillStyle = SKIN; g.beginPath(); g.moveTo(-7, 5); g.quadraticCurveTo(-11, -9, 2, -9); g.quadraticCurveTo(9, -7, 17, -.5); g.quadraticCurveTo(20, 2, 16, 4); g.quadraticCurveTo(5, 8, -7, 5); g.fill();
    g.fillStyle = SHELL; g.beginPath(); g.moveTo(-8, 3); g.quadraticCurveTo(-13, -12, 2, -11); g.quadraticCurveTo(8, -9.5, 11, -5); g.quadraticCurveTo(0, -7, -8, 3); g.fill(); g.strokeStyle = SHELL3; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-7, -5); g.quadraticCurveTo(-3, -9.5, 4, -9); g.stroke();
    g.fillStyle = SKIN2; g.beginPath(); g.moveTo(-3, -7); g.quadraticCurveTo(-9, -19, -5, -23); g.quadraticCurveTo(3, -18, 3, -8); g.fill(); g.fillStyle = '#ff9e8f'; g.beginPath(); g.moveTo(-1.4, -9); g.quadraticCurveTo(-5, -17, -3.6, -19.5); g.quadraticCurveTo(1, -16, 1, -9); g.fill();
    g.fillStyle = '#fff'; oval(g, 5.4, -2.8, 4, 4.8, .1); g.fillStyle = '#1c1235';
    if (hurt) { g.lineWidth = 1.8; g.strokeStyle = '#1c1235'; g.beginPath(); g.moveTo(3, -5); g.lineTo(8, -1); g.moveTo(8, -5); g.lineTo(3, -1); g.stroke(); } else { oval(g, 6.7, -2.5, 2.2, 3.3); g.fillStyle = '#fff'; oval(g, 7.4, -3.9, .9, .9); }
    g.fillStyle = '#1c1235'; oval(g, 17.4, .2, 2.5, 2.2); g.strokeStyle = '#a3592f'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(8, 4); g.quadraticCurveTo(11, 5.4, 14, 3); g.stroke();
    g.restore();
  }

  // The wave of air in front of a boosting runner.
  function bow(g, x, y, a, t) {
    const n = ((Math.round(a / (TAU / 16)) % 16) + 16) % 16, f = (t >> 1) & 1;
    blit(g, 'bow' + n + '/' + f, 42, x, y, q => { q.rotate(n * TAU / 16); for (const [r, w, c] of [[30 + f * 2, 3, '#92dbff'], [26 + f * 2, 2, '#ffffff']]) { q.strokeStyle = c; q.lineWidth = w; q.beginPath(); q.ellipse(-6, 0, r + 4, r - 4, 0, -.95, .95); q.stroke(); } }, false);
  }

  window.Art = { bow, THEMES, Backdrop, Terrain, decor, ring, gem, spring, box, shield, foe, goal, boom, hero, blit, oval };
})();

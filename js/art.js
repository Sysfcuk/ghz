// Everything drawn: palettes, parallax background, terrain, props and the runner. Vector shapes only, no image files.
(function () {
  const TAU = Math.PI * 2;
  const THEMES = [
    { name: 'Noon', sky: ['#0f62e0', '#46aefc', '#c4f0ff'], sun: '#fffbe0', cloud: '#ffffff', far: ['#5b8fd8', '#86b5ee'], mid: ['#2f9e54', '#5cc95a'], sea: ['#1b78e6', '#57c3ff'], near: ['#0f7a3c', '#0a5a30'], soil: ['#d9772f', '#96411a'], grass: ['#55d62b', '#1f9420', '#c8f75a'] },
    { name: 'Sunset', sky: ['#5a2a9c', '#f0587a', '#ffd08a'], sun: '#fff0a8', cloud: '#ffd9c4', far: ['#8a4aa8', '#b765b0'], mid: ['#7a3f86', '#b0567e'], sea: ['#c24b86', '#ffb27a'], near: ['#4b2a6b', '#371f55'], soil: ['#d3603f', '#7d2c3c'], grass: ['#8fd035', '#3f8a35', '#f2ee6b'] },
    { name: 'Morning', sky: ['#1a9fb5', '#7fe0d0', '#fff3c4'], sun: '#ffffff', cloud: '#fffdf0', far: ['#6cb9c0', '#98d6cf'], mid: ['#2fa27e', '#74cf83'], sea: ['#19a0a8', '#86ecd6'], near: ['#127a62', '#0c5c50'], soil: ['#e09a45', '#a5592b'], grass: ['#6fe03c', '#2b9d3a', '#dcff70'] },
    { name: 'Twilight', sky: ['#0d1240', '#2c3f9c', '#7f8ff0'], sun: '#fdf6d8', cloud: '#8796e6', far: ['#2b3a88', '#4152a8'], mid: ['#17506e', '#23748a'], sea: ['#1c3f9a', '#5a8cf0'], near: ['#0c3a52', '#082a40'], soil: ['#a8583f', '#5c2a3c'], grass: ['#3cc95a', '#157a4a', '#9df58a'] },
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
  const TILE = 1200;
  class Backdrop {
    constructor(level) {
      const T = this.T = THEMES[level.theme], R = Level.rng(level.seed + '/sky');
      this.stars = level.theme === 3; this.sky = T.sky.map(snap);
      const layer = (h, draw) => pix(TILE, h, draw);
      const ridge = waves => { const w = waves.map(([n, a]) => [n, a, R.range(0, TAU)]); return x => w.reduce((s, [n, a, p]) => s + a * Math.sin(TAU * n * x / TILE + p), 0); };
      const fill = (g, f, h, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= TILE; x += 6) g.lineTo(x, f(x)); g.lineTo(TILE, h); g.fill(); };
      const wrap = (x, r, draw) => { draw(x); if (x < r) draw(x + TILE); if (x > TILE - r) draw(x - TILE); };

      this.clouds = layer(190, g => {
        for (let i = 0; i < 9; i++) {
          const y = R.range(56, 160), s = R.range(.5, 1.3) * (.55 + y / 330), puffs = Array.from({ length: 6 }, (_, j) => [(j - 2.5) * 17, R.range(-9, 3) - (2.5 - Math.abs(j - 2.5)) * 6, R.range(13, 21)]);
          wrap(R.range(0, TILE), 90, x => {
            g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = T.cloud;
            g.beginPath(); for (const [a, b, r] of puffs) { g.moveTo(a + r, b); g.arc(a, b, r, 0, TAU); } g.fill(); g.beginPath(); g.roundRect(-56, -9, 112, 23, 10); g.fill(); g.restore();
          });
        }
      });
      this.far = layer(150, g => {
        const f = ridge([[3, 22], [7, 13], [13, 6]]);
        fill(g, x => 62 + f(x), 150, T.far[1]);
        const f2 = ridge([[4, 16], [9, 9]]); fill(g, x => 98 + f2(x), 150, T.far[0]);
      });
      this.mid = layer(120, g => {
        const f = ridge([[4, 14], [9, 7]]), top = x => 50 + f(x);
        fill(g, top, 120, T.mid[0]);
        g.save(); g.beginPath(); g.moveTo(0, 120); for (let x = 0; x <= TILE; x += 6) g.lineTo(x, top(x)); g.lineTo(TILE, 120); g.clip();
        g.fillStyle = T.mid[1];
        for (let i = 0; i < 46; i++) { const x = i * TILE / 46, y = top(x) + R.range(4, 40), rx = R.range(12, 26), ry = R.range(6, 12); wrap(x, 30, q => oval(g, q, y, rx, ry)); }
        for (let i = 0; i < 5; i++) {       // waterfalls
          const x = (i + R.range(.2, .8)) * TILE / 5, w = R.range(12, 22), y = top(x) + 12;
          g.fillStyle = T.sea[1]; g.fillRect(x - w / 2, y, w, 110); g.fillStyle = 'rgba(255,255,255,.75)';
          for (let j = 0; j < 4; j++) g.fillRect(x - w / 2 + j * w / 4, y, w / 9, 110);
          oval(g, x, 118, w * .9, 6);
        }
        g.restore();
      });
      this.sea = layer(120, g => {
        const v = g.createLinearGradient(0, 0, 0, 120); v.addColorStop(0, T.sea[1]); v.addColorStop(1, T.sea[0]); g.fillStyle = v; g.fillRect(0, 0, TILE, 120);
        for (let i = 0; i < 230; i++) {
          const y = 120 * R.next() ** 1.5, w = 6 + y * .35 * R.range(.5, 1.6), a = R.range(.25, .8);
          wrap(R.range(0, TILE), 60, x => { g.fillStyle = `rgba(255,255,255,${a})`; g.fillRect(x, y, w, 1 + y / 70); });
        }
      });
      this.near = layer(110, g => {
        const f = ridge([[5, 9], [11, 6]]);
        g.fillStyle = T.near[0]; for (let i = 0; i < 80; i++) { const x = i * TILE / 80, y = 34 + f(x), r = R.range(12, 24); wrap(x, 30, q => oval(g, q, y, r, r)); }
        fill(g, x => 36 + f(x), 110, T.near[0]);
        g.fillStyle = T.near[1]; for (let i = 0; i < 60; i++) { const x = i * TILE / 60, y = 78 + f(x) * .5; wrap(x, 30, q => oval(g, q, y, 22, 14)); } g.fillRect(0, 78, TILE, 32);
      });
      this.floor = snap(T.near[1]);
      this.sun = pix(80, 80, g => { g.fillStyle = T.sun; oval(g, 40, 40, 22, 22); });
      const lerp = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - k) + parseInt(b.substr(i, 2), 16) * k).toString(16).padStart(2, '0')).join('');
      this.bands = Array.from({ length: 10 }, (_, i) => snap(i < 5 ? lerp(T.sky[0], T.sky[1], i / 5) : lerp(T.sky[1], T.sky[2], (i - 5) / 4.5)));
    }
    free() { for (const c of [this.clouds, this.far, this.mid, this.sea, this.near, this.sun]) c.width = 0; }
    strip(g, c, x, y, W, sy = 0, h = c.height) { x = -(((Math.round(x) % TILE) + TILE) % TILE); for (; x < W; x += TILE) g.drawImage(c, 0, sy, TILE, h, x, y, TILE, h); }
    draw(g, camX, t, W, H, lift) {
      const { T } = this, hy = Math.round(H * .46 - lift);
      // Flat bands of sky, as the hardware would have done it.
      const n = 10; for (let i = 0; i < n; i++) { g.fillStyle = this.bands[i]; const y = Math.floor(hy * i / n); g.fillRect(0, y, W, Math.ceil(hy / n) + 1); }
      if (this.stars) { g.fillStyle = '#fff'; for (let i = 0; i < 50; i++) if ((t >> 4) + i & 3) g.fillRect((i * 97) % W, (i * 53) % Math.max(1, Math.floor(hy * .6)), 1, 1); }
      g.drawImage(this.sun, Math.round(W * .74) - 40, Math.round(hy * .36) - 40);
      this.strip(g, this.clouds, camX * .06 + t * .15, hy - 250, W);
      this.strip(g, this.far, camX * .12, hy - 118, W);
      this.strip(g, this.mid, camX * .22, hy - 92, W);
      // The lake slides in rows, nearer rows faster.
      for (let i = 0; i < 24; i++) this.strip(g, this.sea, camX * (.24 + .016 * i), hy + 24 + i * 5, W, i * 5, 5);
      this.strip(g, this.near, camX * .62, hy + 92, W);
      g.fillStyle = this.floor; g.fillRect(0, hy + 201, W, H);
    }
  }

  // ---- terrain: built column by column into 256-wide strips, a few kept at a time ----
  const CHUNK = 256, DEPTH = 500, FRINGE = [9, 10, 12, 13, 13, 12, 10, 9, 8, 9, 11, 14, 15, 14, 11, 9, 8, 8, 10, 12, 12, 10, 8, 9, 11, 13, 14, 13, 12, 10, 9, 8];
  function offsetPoint(p, i, d) { return [p.X[i] - Math.sin(p.A[i]) * d, p.Y[i] + Math.cos(p.A[i]) * d]; }

  class Terrain {
    constructor(L) {
      const T = THEMES[L.theme]; this.T = T; this.L = L; this.live = new Map(); this.sprites = new Map();
      this.tile = pix(64, 64, g => {
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
          const lit = (i + j) % 2 === 0, x = i * 32, y = j * 32;
          g.fillStyle = T.soil[lit ? 0 : 1]; g.fillRect(x, y, 32, 32);
          g.fillStyle = lit ? 'rgba(255,240,190,.3)' : 'rgba(0,0,0,.22)'; g.fillRect(x, y, 32, 3); g.fillRect(x, y, 3, 32);
          g.fillStyle = lit ? 'rgba(80,20,0,.24)' : 'rgba(255,220,170,.16)'; g.fillRect(x + 20, y + 17, 6, 6); g.fillRect(x + 8, y + 9, 5, 5); g.fillRect(x + 3, y + 28, 29, 4);
        }
      });
      this.grass = [T.grass[2], T.grass[0], T.grass[1]].map(snap); this.deep = '#24' + '0024';
    }
    soil(g) { return this.pat || (this.pat = g.createPattern(this.tile, 'repeat')); }
    grassColumn(g, x, y) {
      const f = FRINGE[((x % 32) + 32) % 32], [hi, mid, low] = this.grass;
      g.fillStyle = 'rgba(36,0,36,.35)'; g.fillRect(x, y + f, 1, 3);
      g.fillStyle = low; g.fillRect(x, y + 5, 1, f - 5); g.fillStyle = mid; g.fillRect(x, y + 1, 1, 5); g.fillStyle = hi; g.fillRect(x, y - 1, 1, 2);
    }
    chunk(n) {
      let c = this.live.get(n); if (c) { this.live.delete(n); this.live.set(n, c); return c; }
      const L = this.L, x0 = n * CHUNK, ys = []; let top = Infinity, low = -Infinity;
      for (let i = 0; i < CHUNK + 4; i++) { const q = Level.mainAt(L, x0 + i + .5), y = q ? Math.round(q.y) : null; ys.push(y); if (y !== null && i < CHUNK) { top = Math.min(top, y); low = Math.max(low, y); } }
      if (top === Infinity) c = { none: true };
      else {
        top -= 4; const h = low - top + DEPTH, img = canvas(CHUNK, h), g = img.getContext('2d'); g.translate(-x0, -top);
        for (let i = 0; i < CHUNK; i++) {
          const y = ys[i], x = x0 + i; if (y === null) continue;
          const b = L.bridges.find(o => x >= o.x0 && x < o.x1), s = b ? y + 90 : y;
          g.fillStyle = this.soil(g); g.fillRect(x, s, 1, top + h - s);
          g.fillStyle = 'rgba(36,0,36,.22)'; for (const d of [120, 210, 300, 390]) g.fillRect(x, y + d, 1, top + h - y - d);
          g.fillStyle = this.deep; g.fillRect(x, y + DEPTH - 20, 1, h);
          if (ys[i + 3] !== null && ys[i + 3] - y > 40) { g.fillStyle = 'rgba(36,0,36,.4)'; g.fillRect(x, y, 1, h); }
          if (b) { g.fillStyle = snap(this.T.sea[0]); g.fillRect(x, y + 46, 1, 44); g.fillStyle = snap(this.T.sea[1]); g.fillRect(x, y + 48, 1, 14); g.fillStyle = '#fff'; g.fillRect(x, y + 46, 1, 2); if ((x * 7 + (x >> 4) * 13) % 48 < 12) g.fillRect(x, y + 56 + (x >> 4) % 4 * 6, 1, 1); }
          else this.grassColumn(g, x, y);
        }
        c = { img, x: x0, y: top, end: top + h };
      }
      this.live.set(n, c);
      if (this.live.size > 9) { const [k, old] = this.live.entries().next().value; if (old.img) old.img.width = 0; this.live.delete(k); }
      return c;
    }
    island(p) {
      let c = this.sprites.get(p); if (c) return c;
      const x0 = Math.round(p.X[0]), w = Math.round(p.X[p.X.length - 1]) - x0, y0 = Math.floor(Math.min(...p.Y)) - 4, h = Math.ceil(Math.max(...p.Y)) - y0 + 56;
      const img = canvas(w, h), g = img.getContext('2d'); g.translate(-x0, -y0);
      for (let i = 0; i < w; i++) {
        const y = Math.round(p.at(p.len * i / w).y), t = i / w, thick = Math.round(16 + 26 * Math.min(1, Math.min(t, 1 - t) * 5) + 4 * Math.sin(i * .35)), x = x0 + i;
        g.fillStyle = this.soil(g); g.fillRect(x, y, 1, thick); g.fillStyle = 'rgba(36,0,36,.45)'; g.fillRect(x, y + thick - 5, 1, 5); this.grassColumn(g, x, y);
        if (p.crumble && i % 26 < 9) { g.fillStyle = this.deep; g.fillRect(x, y + 16 + (i % 26) * 2, 1, 3); }
      }
      this.sprites.set(p, c = { img, x: x0, y: y0, w, h }); return c;
    }
    draw(g, x0, x1, y1, crumbling) {
      const a = Math.floor(x0 / CHUNK), b = Math.floor(x1 / CHUNK);
      for (let n = a; n <= b; n++) { const c = this.chunk(n); if (c.none) continue; g.drawImage(c.img, c.x, c.y); if (c.end < y1) { g.fillStyle = this.deep; g.fillRect(c.x, c.end, CHUNK, y1 - c.end); } }
      if (!this.live.has(b + 1)) this.chunk(b + 1);
      for (const p of this.L.paths) {
        if (p.type !== 'float' || p.X[p.X.length - 1] < x0 || p.X[0] > x1) continue;
        const c = this.island(p), t = crumbling.get(p) || 0;
        if (t < 34) { g.drawImage(c.img, c.x + (t ? (t >> 1 & 1) : 0), c.y); continue; }
        for (let i = 0; i * 16 < c.w; i++) { const f = t - 34 - i * 2, y = f > 0 ? Math.round(.11 * f * f) : 0; if (y < 700) g.drawImage(c.img, i * 16, 0, 16, c.h, c.x + i * 16, c.y + y, 16, c.h); }
      }
    }
    free() { for (const c of [...this.live.values(), ...this.sprites.values()]) if (c.img) c.img.width = 0; this.live.clear(); this.sprites.clear(); }
    baked(key, x, y, w, h, draw, glass) {
      let c = this.sprites.get(key); if (!c) this.sprites.set(key, c = { img: pix(w, h, q => { q.translate(-x, -y); draw(q); }, !glass, glass) });
      return c.img;
    }
    drawLoop(g, l, front) {
      const R = Math.round(l.r + 40), x = Math.round(l.x) - R, y = Math.round(l.y - l.r) - R;
      g.drawImage(this.baked('loop' + l.x + front, x, y, R * 2, R * 2, q => { if (front) { q.beginPath(); q.rect(l.x, l.y - 400, 200, 398); q.clip(); } this.loop(q, l, front); }), x, y);
    }
    drawTube(g, t, front) {
      const P = t.path, xs = P.X.slice(t.from, t.to + 1), x = Math.floor(Math.min(...xs)) - 30, y = Math.floor(P.Y[t.from]) - 50, w = Math.ceil(Math.max(...xs)) - x + 60, h = Math.ceil(P.Y[t.to]) - y + 30;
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
  };
  function decor(g, d, t) {
    const n = d.type === 'sunflower' ? (t >> 4) % 4 : d.type === 'palm' ? (t >> 5) % 2 : 0;
    blit(g, d.type + n + d.f, 124, d.x, d.y + 2, q => { q.scale(d.f, 1); PROP[d.type](q, { t: 0 }, d.type === 'sunflower' ? n * 7.85 : n * 60); });
  }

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
      const pose = { walk: { mode: 'run', speed: 3.6, phase: f * TAU / 6, t: f * 2 }, run: { mode: 'run', speed: 9, phase: f * TAU / 4 / 1.6, t: f * 3 }, ball: { mode: 'ball', phase: f * TAU / 8 }, rev: { mode: 'rev', t: f * 1.5 } }[o.mode] || { mode: o.mode, speed: 3, t: f * 5, cheer: o.cheer };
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
    const lean = fast ? .34 : run ? Math.min(.24, speed * .045) : skid ? -.35 : hurt ? -.5 : 0, bob = run ? Math.abs(Math.sin(phase)) * 2 : Math.sin(t * .06) * .7;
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

  window.Art = { THEMES, Backdrop, Terrain, decor, ring, gem, spring, box, shield, foe, goal, boom, hero, blit, oval };
})();

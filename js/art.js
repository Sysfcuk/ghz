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

  // ---- background --------------------------------------------------------
  const TILE = 1200;
  class Backdrop {
    constructor(level, W, H, dpr) {
      const T = this.T = THEMES[level.theme], R = Level.rng(level.seed + '/sky');
      this.W = W; this.H = H; this.u = Math.min(1.7, Math.max(.8, H / 440)); this.k = this.u * dpr; this.stars = level.theme === 3;
      const u = this.u, layer = (h, draw) => { const c = canvas(TILE * this.k, h * this.k), g = c.getContext('2d'); g.scale(this.k, this.k); draw(g); return { c, h: h * u, w: TILE * u }; };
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
        const v = g.createLinearGradient(0, 40, 0, 110); v.addColorStop(0, T.near[1] + '00'); v.addColorStop(1, T.near[1]); g.fillStyle = v; g.fillRect(0, 40, TILE, 70);
      });
    }
    strip(g, L, x, y) { x = -(((x % L.w) + L.w) % L.w); for (; x < this.W; x += L.w) g.drawImage(L.c, x, y, L.w + .6, L.h); }
    draw(g, camX, t, lift) {
      const { T, W, H, u } = this, hy = H * .47 - lift;
      const v = g.createLinearGradient(0, 0, 0, hy); v.addColorStop(0, T.sky[0]); v.addColorStop(.55, T.sky[1]); v.addColorStop(1, T.sky[2]);
      g.fillStyle = v; g.fillRect(0, 0, W, hy + 2);
      if (this.stars) { g.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { g.globalAlpha = .4 + .4 * Math.sin(t * .05 + i); g.fillRect((i * 97.3) % W, (i * 53.7) % (hy * .7), 1.6, 1.6); } g.globalAlpha = 1; }
      const sx = W * .76, sy = hy * .42; g.fillStyle = T.sun; g.globalAlpha = .16; oval(g, sx, sy, 62 * u, 62 * u); g.globalAlpha = .3; oval(g, sx, sy, 44 * u, 44 * u); g.globalAlpha = 1; oval(g, sx, sy, 28 * u, 28 * u);
      this.strip(g, this.clouds, camX * .05 + t * .15, hy - 250 * u);
      this.strip(g, this.far, camX * .09, hy - 118 * u);
      this.strip(g, this.mid, camX * .17, hy - 92 * u);
      // The lake slides in bands, nearer bands faster.
      const n = 12, S = this.sea, sh = S.c.height / n, dh = S.h / n;
      for (let i = 0; i < n; i++) {
        let x = camX * (.19 + .035 * i) + Math.sin(t * .03 + i) * 3; x = -(((x % S.w) + S.w) % S.w);
        for (; x < W; x += S.w) g.drawImage(S.c, 0, i * sh, S.c.width, sh, x, hy + 24 * u + i * dh, S.w + .6, dh + .6);
      }
      const ny = hy + 92 * u; this.strip(g, this.near, camX * .66, ny);
      g.fillStyle = T.near[1]; g.fillRect(0, ny + 109 * u, W, H);
    }
  }

  // ---- terrain, prebuilt as Path2D chunks --------------------------------
  const CHUNK = 520;
  function offsetPoint(p, i, d) { return [p.X[i] - Math.sin(p.A[i]) * d, p.Y[i] + Math.cos(p.A[i]) * d]; }
  function trace(shape, pts) { pts.forEach(([x, y], i) => i ? shape.lineTo(x, y) : shape.moveTo(x, y)); }
  function grassShape(p, a, b) {
    const s = new Path2D(), top = [], low = [];
    for (let i = a; i <= b; i++) {
      top.push([p.X[i], p.Y[i] - 1.5]);
      const w = p.S[i] / 13 % 1; low.push(offsetPoint(p, i, 9 + 7 * Math.abs(Math.sin(p.S[i] * .19)) + 3 * w));
    }
    trace(s, top); for (const q of low.reverse()) s.lineTo(q[0], q[1]); s.closePath(); return s;
  }
  function lineShape(p, a, b) { const s = new Path2D(); for (let i = a; i <= b; i++) i === a ? s.moveTo(p.X[i], p.Y[i]) : s.lineTo(p.X[i], p.Y[i]); return s; }

  class Terrain {
    constructor(L) {
      const T = THEMES[L.theme]; this.T = T; this.L = L; this.chunks = []; this.islands = [];
      const c = canvas(128, 128), g = c.getContext('2d');
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
        const lit = (i + j) % 2 === 0, x = i * 64, y = j * 64;
        g.fillStyle = T.soil[lit ? 0 : 1]; g.fillRect(x, y, 64, 64);
        g.fillStyle = lit ? 'rgba(255,240,190,.2)' : 'rgba(0,0,0,.16)'; g.fillRect(x, y, 64, 6); g.fillRect(x, y, 6, 64);
        g.fillStyle = lit ? 'rgba(80,20,0,.14)' : 'rgba(255,220,170,.08)'; g.fillRect(x + 40, y + 34, 12, 12); g.fillRect(x + 16, y + 18, 9, 9);
      }
      this.tile = c;
      const floor = L.bottom + 1600;
      for (const p of L.paths) {
        if (p.type === 'float') { this.islands.push(this.island(p)); continue; }
        let a = 0; const n = p.X.length;
        for (let i = 1; i < n; i++) {
          const cut = p.K[i] || i === n - 1 || p.X[i] - p.X[a] >= CHUNK;
          if (!cut) continue;
          const b = p.K[i] ? i - 1 : i;
          if (b > a) {
            const s = new Path2D(); s.moveTo(p.X[a], floor); for (let j = a; j <= b; j++) s.lineTo(p.X[j], p.Y[j]); s.lineTo(p.X[b] + .8, p.Y[b]); s.lineTo(p.X[b] + .8, floor); s.closePath();
            this.chunks.push({ x0: p.X[a], x1: p.X[b], body: s, grass: grassShape(p, a, b), line: lineShape(p, a, b) });
          }
          while (p.K[i] && i < n - 1) i++;          // loops, tubes and bridges draw themselves
          a = i;
        }
      }
    }
    island(p) {
      const n = p.X.length - 1, s = new Path2D(), x0 = p.X[0], w = p.X[n] - x0;
      for (let i = 0; i <= n; i++) i ? s.lineTo(p.X[i], p.Y[i]) : s.moveTo(p.X[i], p.Y[i]);
      for (let i = n; i >= 0; i--) { const t = (p.X[i] - x0) / w; s.lineTo(p.X[i], p.Y[i] + 12 + 40 * Math.sin(Math.PI * t) ** .6 + 5 * Math.sin(i * 1.3)); }
      s.closePath();
      return { path: p, x0, x1: x0 + w, body: s, grass: grassShape(p, 0, n), line: lineShape(p, 0, n) };
    }
    pattern(g) { return this.pat || (this.pat = (() => { const p = g.createPattern(this.tile, 'repeat'); p.setTransform(new DOMMatrix().scale(.5)); return p; })()); }
    drawChunk(g, c, deep) {
      g.fillStyle = this.pattern(g); g.fill(c.body);
      if (deep) { g.fillStyle = 'rgba(40,5,20,.2)'; for (const d of [120, 250, 400]) { g.save(); g.translate(0, d); g.fill(c.body); g.restore(); } }
      g.fillStyle = 'rgba(40,5,0,.25)'; g.save(); g.translate(0, 5); g.fill(c.grass); g.restore();
      g.fillStyle = this.T.grass[1]; g.fill(c.grass);
      g.lineCap = 'round'; g.strokeStyle = this.T.grass[0]; g.lineWidth = 9; g.save(); g.translate(0, 3.5); g.stroke(c.line); g.restore();
      g.strokeStyle = this.T.grass[2]; g.lineWidth = 2.4; g.stroke(c.line);
    }
    draw(g, x0, x1, crumbling) {
      for (const c of this.chunks) if (c.x1 > x0 && c.x0 < x1) this.drawChunk(g, c, true);
      for (const c of this.islands) if (c.x1 > x0 && c.x0 < x1) {
        const t = crumbling.get(c.path) || 0;
        if (!t) { this.drawChunk(g, c, false); if (c.path.crumble) this.cracks(g, c); continue; }
        if (t < 34) { g.save(); g.translate(Math.sin(t * 2.1) * 1.6, 0); this.drawChunk(g, c, false); this.cracks(g, c); g.restore(); continue; }
        // Breaks up from the left, column by column.
        const n = 9, w = (c.x1 - c.x0) / n;
        for (let i = 0; i < n; i++) {
          const f = t - 34 - i * 3, y = f > 0 ? .11 * f * f : 0; if (y > 900) continue;
          g.save(); g.translate(0, y); g.beginPath(); g.rect(c.x0 + i * w, c.path.Y[0] - 200, w, 500); g.clip(); this.drawChunk(g, c, false); g.restore();
        }
      }
    }
    cracks(g, c) {
      const p = c.path; g.strokeStyle = 'rgba(40,5,20,.55)'; g.lineWidth = 2;
      for (let i = 4; i < p.X.length - 3; i += 5) { const x = p.X[i], y = p.Y[i] + 12; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5, y + 8); g.lineTo(x - 2, y + 15); g.lineTo(x + 3, y + 23); g.stroke(); }
    }
    // A log bridge over a pond, dipping under the runner's feet.
    bridge(g, b, dip) {
      const T = this.T, w = b.x1 - b.x0;
      g.fillStyle = this.pattern(g); g.fillRect(b.x0 - 1, b.y + 96, w + 2, 1500);
      g.fillStyle = 'rgba(40,5,20,.2)'; for (const d of [120, 250, 400]) g.fillRect(b.x0 - 1, b.y + d, w + 2, 1500 - d);
      g.fillStyle = 'rgba(20,5,30,.4)'; g.fillRect(b.x0 - 1, b.y + 2, w + 2, 50);
      const v = g.createLinearGradient(0, b.y + 48, 0, b.y + 100); v.addColorStop(0, T.sea[1]); v.addColorStop(1, T.sea[0]); g.fillStyle = v; g.fillRect(b.x0 - 1, b.y + 48, w + 2, 52);
      g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(b.x0, b.y + 48, w, 2.5);
      for (let i = 0; i < w / 34; i++) g.fillRect(b.x0 + 6 + i * 34, b.y + 58 + (i * 7) % 22, 15, 2);
      for (let x = b.x0 + 8; x < b.x1; x += 16) {
        const y = b.y + 7 + dip(x); g.fillStyle = '#6d3713'; oval(g, x, y, 8.4, 8.4); g.fillStyle = '#c98544'; oval(g, x, y - 1, 7, 6.6); g.fillStyle = '#8d4d20'; oval(g, x, y - 1, 3.2, 3);
      }
      for (const x of [b.x0 - 4, b.x1 + 4]) { g.fillStyle = '#6d3713'; g.fillRect(x - 6, b.y - 24, 12, 34); g.fillStyle = '#c98544'; g.fillRect(x - 6, b.y - 24, 5, 34); g.fillStyle = '#ffe07a'; g.fillRect(x - 7.5, b.y - 26, 15, 5); }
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
  function decor(g, d, t) { g.save(); g.translate(d.x, d.y + 3); g.scale(d.s * d.f, d.s); PROP[d.type](g, d, t); g.restore(); }

  function ring(g, x, y, t) {
    const w = Math.abs(Math.cos(t * .075)) * 7.6 + 1; g.lineWidth = 4.6; g.strokeStyle = '#b96a00'; g.beginPath(); g.ellipse(x, y + .8, w, 8.6, 0, 0, TAU); g.stroke();
    g.lineWidth = 3; g.strokeStyle = '#ffcf1a'; g.beginPath(); g.ellipse(x, y, w, 8.6, 0, 0, TAU); g.stroke();
    g.lineWidth = 1.4; g.strokeStyle = '#fffbd0'; g.beginPath(); g.ellipse(x, y, w, 8.6, 0, 3.4, 4.7); g.stroke();
  }
  function gem(g, x, y, t) {
    y += Math.sin(t * .06) * 4; g.save(); g.translate(x, y); g.globalAlpha = .25; g.fillStyle = '#aefcff'; oval(g, 0, 0, 25 + Math.sin(t * .1) * 3, 25 + Math.sin(t * .1) * 3); g.globalAlpha = 1;
    const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.fill(); };
    poly('#0a8f9c', [-15, -5], [-8, -14], [8, -14], [15, -5], [0, 16]); poly('#4df0e6', [-15, -5], [-8, -14], [-5, -5], [0, 16]); poly('#c9fffb', [-8, -14], [8, -14], [5, -5], [-5, -5]); poly('#20c4c9', [-5, -5], [5, -5], [0, 16]); g.restore();
  }
  function spring(g, s) {
    const up = s.t > 12 ? 16 : 0; g.save(); g.translate(s.x, s.y); g.strokeStyle = '#8b98a8'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 4; i++) g.lineTo(i % 2 ? 9 : -9, -4 - (8 + up) * i / 4); g.stroke();
    g.fillStyle = '#5a6675'; g.fillRect(-17, -5, 34, 6); g.fillStyle = '#c21a2c'; g.beginPath(); g.roundRect(-18, -19 - up, 36, 9, 4); g.fill(); g.fillStyle = '#ff5f5f'; g.beginPath(); g.roundRect(-16, -19 - up, 32, 4, 2); g.fill(); g.restore();
  }
  function box(g, b, t) {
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
  function foe(g, f, t) {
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
  function goal(g, G, spin, t) {
    g.save(); g.translate(G.x, G.y); g.fillStyle = '#5a6675'; g.fillRect(-4, -72, 8, 74); g.fillStyle = '#c9d4e0'; g.fillRect(-4, -72, 3, 74); g.translate(0, -88);
    const c = Math.cos(spin); g.scale(Math.max(.06, Math.abs(c)), 1);
    g.fillStyle = '#23304a'; g.beginPath(); g.roundRect(-39, -29, 78, 58, 12); g.fill(); g.fillStyle = c > 0 ? '#ffc21a' : '#6b3fd6'; g.beginPath(); g.roundRect(-34, -24, 68, 48, 8); g.fill();
    if (c > 0) { g.fillStyle = '#23304a'; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(-30 + i * 10, -20 + j * 10, 10, 10); }
    else { g.translate(0, 21); g.scale(.92, .92); runner(g, { mode: 'idle', t, speed: 0, cheer: true }); }
    g.restore();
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

  window.Art = { THEMES, Backdrop, Terrain, decor, ring, gem, spring, box, shield, foe, goal, runner, oval };
})();

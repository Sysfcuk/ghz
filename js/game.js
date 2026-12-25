// Glue: loop, camera, input, effects and screens.
(function () {
  const $ = id => document.getElementById(id), TAU = Math.PI * 2;
  const cv = $('game'), g = cv.getContext('2d', { alpha: false });
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('dillo.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('dillo.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

  let W, H, dpr, level, sim, back, land, state = 'title', fx = [], trail = [], cam, clock = 0, phase = 0, shake = 0, spin = 0, sag, acc = 0, lastT = 0, titleHold = 0;
  let autoRun = store.get('auto', false);

  // ---- setup -------------------------------------------------------------
  function resize() {
    W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    if (level) back = new Art.Backdrop(level, W, H, dpr);
    drawMap();
  }
  function load(seed) {
    level = Level.generate(seed); land = new Art.Terrain(level); back = new Art.Backdrop(level, W, H, dpr);
    try { history.replaceState(null, '', '#' + level.seed.toLowerCase()); } catch { /* sandboxed */ }
    reset();
  }
  function reset() {
    sim = new Sim(level); fx = []; trail = []; spin = 0; shake = 0; acc = 0; phase = 0;
    cam = { x: sim.p.x + 40, y: sim.p.y, z: 1, px: sim.p.x + 40, py: sim.p.y, pz: 1, pan: 40, hold: 0 }; sag = { b: null, x: 0, d: 0 };
  }
  function show(next) {
    state = next; clearKeys(); if (next !== 'play') $('say').classList.remove('show');
    $('title').hidden = next !== 'title'; $('pause').hidden = next !== 'pause'; $('over').hidden = next !== 'over';
    $('hud').hidden = next === 'title' || next === 'over'; $('pads').hidden = next !== 'play';
  }
  function play(seed) {
    Sound.start();
    if (seed !== undefined && Level.cleanSeed(seed) !== level.seed) load(seed); else reset();
    show('play'); Sound.music(level.seed); say(level.seed); document.activeElement?.blur();
  }
  function home() { Sound.stop(); $('seed').value = level.seed; reset(); show('title'); drawMap(); }
  function pause() { if (state === 'play') { show('pause'); Sound.suspend(true); } }
  function resume() { Sound.suspend(false); show('play'); lastT = 0; }
  function say(text) { const e = $('say'); e.textContent = text; e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }

  const clockText = f => { const t = Math.floor(f / 6); return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`; };
  const mph = v => Math.round(v * 14);
  function finish() {
    const best = store.get('best2', {}), old = best[level.seed], isBest = !old || sim.time < old;
    if (isBest) { best[level.seed] = sim.time; const k = Object.keys(best); if (k.length > 300) delete best[k[0]]; store.set('best2', best); }
    // Rank on average pace, with gems able to lift it.
    const pace = level.goal.x / sim.time + sim.gemCount * .35 + Math.min(1, sim.count / 150);
    $('rank').textContent = pace > 9.8 ? 'S' : pace > 8.7 ? 'A' : pace > 7 ? 'B' : 'C';
    $('oSeed').textContent = `${level.seed}${isBest && old ? ', new best time' : ''}`;
    $('oTime').textContent = clockText(sim.time); $('oBest').textContent = clockText(isBest ? sim.time : old);
    $('oRings').textContent = `${sim.count} of ${level.rings.length}`; $('oGems').textContent = `${sim.gemCount} of 3`; $('oTop').textContent = `${mph(sim.topSpeed)} mph`;
    show('over');
  }
  function drawMap() {
    const c = $('map'), w = c.clientWidth, h = c.clientHeight; if (!w || !level) return;
    c.width = w * 2; c.height = h * 2; const m = c.getContext('2d'), T = Art.THEMES[level.theme]; m.scale(2, 2);
    const v = m.createLinearGradient(0, 0, 0, h); v.addColorStop(0, T.sky[1]); v.addColorStop(1, T.sky[2]); m.fillStyle = v; m.fillRect(0, 0, w, h);
    // The level runs steadily downhill; most of that is taken out here so the features show.
    const G = level.goal, sx = w / G.x, flat = (x, y) => y - .8 * x * G.y / G.x, raw = [];
    for (const p of level.paths) if (p.type === 'main' && !p.wall) for (let i = 0; i < p.X.length; i += 3) if (!Level.open(p.K[i]) && p.X[i] >= -20 && p.X[i] <= G.x + 20) raw.push([p.X[i], flat(p.X[i], p.Y[i])]);
    let lo = Infinity, hi = -Infinity; for (const q of raw) { lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }
    const X = x => x * sx, Y = (y, x) => 15 + (flat(x, y) - lo) / (hi - lo) * (h - 24), pts = raw.map(q => [X(q[0]), 15 + (q[1] - lo) / (hi - lo) * (h - 24)]);
    m.beginPath(); m.moveTo(0, h); for (const q of pts) m.lineTo(...q); m.lineTo(w, h); m.fillStyle = T.soil[0]; m.fill();
    m.beginPath(); for (const q of pts) m.lineTo(...q); m.lineWidth = 3; m.strokeStyle = T.grass[1]; m.lineJoin = 'round'; m.stroke();
    m.lineWidth = 2; for (const l of level.loops) { m.beginPath(); m.arc(X(l.x), Y(l.y, l.x) - 6, 4.5, 0, TAU); m.stroke(); }
    m.fillStyle = '#0a8f9c'; for (const q of level.gems) { m.beginPath(); m.arc(X(q.x), Y(q.y, q.x) - 2, 3, 0, TAU); m.fill(); }
  }

  // ---- input -------------------------------------------------------------
  const keys = {}, touches = new Map();
  const KEY = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down', ShiftLeft: 'down', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump' };
  function clearKeys() { for (const k in keys) keys[k] = false; touches.clear(); paintKeys(); }
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) { if (state === 'play') pause(); else if (state === 'pause') resume(); return; }
    if (state === 'play' && KEY[e.code]) { keys[KEY[e.code]] = true; e.preventDefault(); }
  });
  addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = false; });

  // Thumbs land imprecisely, so each half of the screen is one big control:
  // left half picks a direction, right half is Jump except around the Spin button.
  let mid = 0;
  function zone(e, old) {
    if (old ? old.side === 'move' : e.clientX < W * .5) {
      if (!old) { const r = $('stick').getBoundingClientRect(); mid = r.left + r.width / 2; if (e.clientX > mid + 100) mid = e.clientX - 40; }
      else if (e.clientX > mid + 95) mid = e.clientX - 95; else if (e.clientX < mid - 95) mid = e.clientX + 95;
      return { side: 'move', key: e.clientX < mid ? 'left' : 'right' };
    }
    if (old) return old;
    const r = $('kD').getBoundingClientRect(), d = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    return { side: 'act', key: d < 54 ? 'down' : 'jump' };
  }
  const touching = k => { for (const t of touches.values()) if (t.key === k) return true; return false; };
  function paintKeys() { for (const [id, k] of [['kL', 'left'], ['kR', 'right'], ['kD', 'down'], ['kJ', 'jump']]) $(id).classList.toggle('on', !!keys[k] || touching(k)); }
  addEventListener('pointerdown', e => {
    if (e.pointerType !== 'mouse') document.body.classList.add('touch');
    if (state !== 'play' || e.target.closest('button') || e.pointerType === 'mouse') return;
    e.preventDefault(); touches.set(e.pointerId, zone(e)); paintKeys();
  }, { passive: false });
  addEventListener('pointermove', e => { const t = touches.get(e.pointerId); if (t) { touches.set(e.pointerId, zone(e, t)); paintKeys(); } });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, e => { if (touches.delete(e.pointerId)) paintKeys(); });
  document.addEventListener('touchmove', e => { if (state === 'play') e.preventDefault(); }, { passive: false });
  addEventListener('contextmenu', e => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  function input() {
    const i = {}; for (const k of ['left', 'right', 'down', 'jump']) i[k] = !!keys[k] || touching(k);
    if (autoRun && !i.left) i.right = true;
    return i;
  }

  // ---- effects -----------------------------------------------------------
  const puff = (x, y, n, col, sp = 2, life = 22, size = 5, grav = 0) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU; fx.push({ k: 'dot', x, y, vx: Math.cos(a) * sp * Math.random(), vy: Math.sin(a) * sp * Math.random(), life, max: life, size: size * (.5 + Math.random()), col, grav }); } };
  const halo = (x, y, col, r) => fx.push({ k: 'halo', x, y, vx: 0, vy: 0, life: 18, max: 18, size: r, col, grav: 0 });
  const buzz = ms => { try { navigator.vibrate?.(ms); } catch { /* unsupported */ } };
  function react(e) {
    const p = sim.p, live = state === 'play';
    if (live) Sound.sfx(e.type);
    switch (e.type) {
      case 'ring': for (let i = 0; i < 4; i++) fx.push({ k: 'star', x: e.x, y: e.y, vx: Math.cos(i * TAU / 4 + .6) * 1.5, vy: Math.sin(i * TAU / 4 + .6) * 1.5, life: 16, max: 16, size: 5, col: '#fff3a0', grav: 0 }); break;
      case 'gem': halo(e.x, e.y, '#8ffcf4', 70); puff(e.x, e.y, 14, '#8ffcf4', 4, 34, 4); if (live) say('Gem!'); break;
      case 'pop': halo(e.x, e.y, '#ffffff', 44); puff(e.x, e.y, 12, '#ffb13d', 4, 26, 6); shake = 5; if (live) buzz(15); break;
      case 'box': halo(e.x, e.y, '#ffffff', 50); puff(e.x, e.y, 12, '#c9d4e0', 4, 24, 5); shake = 4; if (live) buzz(15); break;
      case 'shoes': if (live) { say('Speed shoes!'); Sound.tempo(1.25); } break;
      case 'shoesOff': if (live) Sound.tempo(1); break;
      case 'shield': halo(p.x, p.y, '#8ffcf4', 60); if (live) say('Shield!'); break;
      case 'crumble': shake = 4; break;
      case 'launch': halo(p.x, p.y, '#ffffff', 60); cam.hold = 16; puff(p.x, p.y + 14, 12, '#f3e2c0', 3, 26, 7); break;
      case 'spring': halo(e.x, e.y - 14, '#ff9d9d', 50); if (live) buzz(12); break;
      case 'slam': puff(p.x, p.y + 16, 9, '#f3e2c0', 2.6, 24, 7); shake = 3; break;
      case 'skid': case 'rev': puff(p.x + p.face * 6, p.y + 16, 4, '#f3e2c0', 2, 18, 6); break;
      case 'hurt': case 'bonk': shake = 9; if (live) buzz(60); break;
      case 'goal': halo(e.x, e.y - 80, '#fff6a0', 120); if (live) Sound.stop(); break;
    }
  }
  // Bridges dip most in the middle, and in a V centred on whoever is standing there.
  function dip(b, x) {
    if (sag.b !== b) return 0;
    const at = clamp((sag.x - b.x0) / (b.x1 - b.x0), .001, .999), t = clamp((x - b.x0) / (b.x1 - b.x0), 0, 1);
    return sag.d * 14 * Math.sin(Math.PI * at) * Math.sin(Math.PI / 2 * (t < at ? t / at : (1 - t) / (1 - at)));
  }
  function tick() {
    clock++;
    let inp;
    if (state === 'title') { inp = autopilot(sim); if (sim.done && sim.frame > sim.doneAt + 200) { reset(); return; } }
    else inp = state === 'over' ? {} : input();
    sim.step(inp);
    for (const e of sim.events) react(e);
    sim.events.length = 0;
    const p = sim.p, v = sim.speed();
    phase += p.grounded ? (p.ball ? p.g / 17 : p.g * .052 + Math.sign(p.g) * .05) : p.face * (.2 + Math.abs(p.vx) * .03);
    trail.push({ x: p.x, y: p.y }); if (trail.length > 14) trail.shift();
    if (p.grounded && v > 6.5 && clock % 3 === 0 && !p.kind) fx.push({ k: 'dot', x: p.x - Math.cos(p.a) * 10, y: p.y + 15, vx: -Math.sign(p.g), vy: -Math.random(), life: 18, max: 18, size: 3 + Math.random() * 4, col: '#e9ffd0', grav: 0 });
    for (const f of fx) { f.x += f.vx; f.y += f.vy; f.vy += f.grav; f.life--; }
    fx = fx.filter(f => f.life > 0);
    if (shake) shake--;
    spin = sim.done ? Math.max(0, 1 - (sim.frame - sim.doneAt) / 95) ** 2 * -26 + Math.PI : 0;

    const on = p.grounded && level.bridges.find(b => p.x > b.x0 && p.x < b.x1 && Math.abs(p.y + 18 - b.y) < 6);
    if (on) { sag.b = on; sag.x = p.x; sag.d += (1 - sag.d) * .15; } else sag.d *= .85;

    // Camera, after the originals: a small dead zone, a 16 px/frame limit so real speed outruns it, a loose
    // vertical hold in the air, and a slow pan ahead once you hit top speed. It also widens a little when flying along.
    const c = cam; c.px = c.x; c.py = c.y; c.pz = c.z;
    const vx = p.x - p.px, base = Math.min(W / 330, H / 250), wide = W / base, gone = clamp((v - 6) / 6, 0, 1);
    const zt = 1 - .17 * gone;
    c.z += (zt - c.z) * (zt < c.z ? .03 : .015);
    if (Math.abs(vx) > .5 && p.kind !== Level.LOOP && p.kind !== Level.TUBE) {
      const want = Math.sign(vx) * wide * (Math.abs(vx) >= 5.5 ? .24 : .1); c.pan += clamp(want - c.pan, -1.6, 1.6);
    }
    if (c.hold) c.hold--;
    else {
      let dx = p.x + c.pan - c.x; if (sim.done) dx = Math.min(dx, level.goal.x + 90 - c.x);
      c.x += clamp(Math.abs(dx) > 4 ? dx - Math.sign(dx) * 4 : 0, -16, 16);
    }
    c.x = clamp(c.x, p.x - wide * .42, sim.done ? c.x : p.x + wide * .42);
    const dy = p.y - c.y;
    if (p.grounded) { const m = Math.abs(p.g) < 8 ? 6 : 16; c.y += clamp(dy, -m, m); }
    else if (Math.abs(dy) > 32) c.y += clamp(dy - Math.sign(dy) * 32, -16, 16);
    if (state === 'play' && sim.done && sim.frame > sim.doneAt + 130) finish();
  }

  // ---- drawing -----------------------------------------------------------
  function render(a) {
    const p = sim.p, base = Math.min(W / 330, H / 250), z = base * mix(cam.pz, cam.z, a), tall = H > W;
    const jx = calm || !shake ? 0 : (Math.random() - .5) * shake, jy = calm || !shake ? 0 : (Math.random() - .5) * shake;
    const cx = mix(cam.px, cam.x, a) + jx, cy = mix(cam.py, cam.y, a) + jy, fy = state === 'title' && tall ? .43 : tall ? .57 : .6;
    const x0 = cx - W / 2 / z, x1 = cx + W / 2 / z, y0 = cy - H * fy / z, y1 = y0 + H / z, seen = (x, r) => x > x0 - r && x < x1 + r;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    back.draw(g, cx, clock, (tall ? 0 : 10) + 55 * clamp(cy / level.bottom, 0, 1));
    g.setTransform(dpr * z, 0, 0, dpr * z, -x0 * z * dpr, -y0 * z * dpr);

    for (const t of level.tubes) if (seen(t.path.X[t.from] + 120, 260)) land.tube(g, t, false);
    for (const l of level.loops) if (seen(l.x, l.r + 40)) land.loop(g, l, false);
    for (const d of level.decor) if (seen(d.x, 70)) Art.decor(g, d, clock);
    for (const f of sim.foes) if (f.type === 'fish' && !f.dead && seen(f.x, 30)) Art.foe(g, f, clock);
    land.draw(g, x0, x1, sim.crumbling);
    for (const b of level.bridges) if (b.x1 > x0 && b.x0 < x1) land.bridge(g, b, wx => dip(b, wx));
    for (const s of sim.springs) if (seen(s.x, 40)) Art.spring(g, s);
    for (const b of sim.boxes) if (seen(b.x, 30)) Art.box(g, b, clock);
    if (seen(level.goal.x, 60)) Art.goal(g, level.goal, spin, clock);
    for (const r of sim.rings) if (!r.got && seen(r.x, 12)) Art.ring(g, r.x, r.y, clock);
    for (const r of sim.loose) if (r.life > 60 || r.life & 4) Art.ring(g, r.x, r.y, clock * 2);
    for (const q of sim.gems) if (!q.got && seen(q.x, 30)) Art.gem(g, q.x, q.y, clock);
    for (const f of sim.foes) if (!f.dead && f.y !== undefined && (f.type !== 'fish' || f.y < f.homeY - 15) && seen(f.x, 30)) Art.foe(g, f, clock);

    const x = mix(p.px, p.x, a), y = mix(p.py, p.y, a) + (sag.b && p.grounded ? dip(sag.b, x) : 0), v = sim.speed();
    if (v > 7 && trail.length > 3) {
      g.lineCap = 'round'; const k = clamp((v - 7) / 4, 0, 1);
      for (let i = 1; i < trail.length; i++) { const q = trail[i - 1], n = i === trail.length - 1 ? { x, y } : trail[i], t = i / trail.length; g.globalAlpha = t * .4 * k; g.strokeStyle = t > .55 ? '#b79bff' : '#ffd21f'; g.lineWidth = 4 + t * 22; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(n.x, n.y); g.stroke(); }
      g.globalAlpha = 1;
    }
    if (!p.safe || p.hurt || clock & 4) {
      let da = p.a - p.pa; da -= Math.round(da / TAU) * TAU;
      const mode = p.charge ? 'rev' : p.ball ? 'ball' : p.hurt ? 'hurt' : !p.grounded ? 'air' : p.skid ? 'skid' : Math.abs(p.g) > .15 ? 'run' : 'idle';
      g.save(); g.translate(x, y); g.rotate(p.pa + da * a); g.translate(0, 18); if (p.face < 0) g.scale(-1, 1);
      Art.runner(g, { mode, t: clock, speed: v, phase: p.face < 0 ? -phase : phase, cheer: sim.done && mode === 'idle' }); g.restore();
    }
    if (p.shield) Art.shield(g, x, y, clock);
    for (const t of level.tubes) if (seen(t.path.X[t.from] + 120, 260)) land.tube(g, t, true);
    for (const l of level.loops) if (seen(l.x, l.r + 40) && p.path === l.path && p.s > (l.path.S[l.from] + l.path.S[l.to]) / 2) {
      g.save(); g.beginPath(); g.rect(l.x, l.y - 3 * l.r, l.r + 60, 3 * l.r - 2); g.clip(); land.loop(g, l, true); g.restore();
    }
    for (const f of fx) {
      const t = f.life / f.max; g.globalAlpha = t;
      if (f.k === 'halo') { g.strokeStyle = f.col; g.lineWidth = 7 * t; g.beginPath(); g.arc(f.x, f.y, f.size * (1 - t * t), 0, TAU); g.stroke(); }
      else if (f.k === 'star') { const s = f.size * t; g.fillStyle = f.col; g.beginPath(); g.moveTo(f.x, f.y - s); g.lineTo(f.x + s * .3, f.y); g.lineTo(f.x, f.y + s); g.lineTo(f.x - s * .3, f.y); g.moveTo(f.x - s, f.y); g.lineTo(f.x, f.y + s * .3); g.lineTo(f.x + s, f.y); g.lineTo(f.x, f.y - s * .3); g.fill(); }
      else { g.fillStyle = f.col; Art.oval(g, f.x, f.y, f.size * (.4 + t * .6), f.size * (.4 + t * .6)); }
    }
    g.globalAlpha = 1;

    // Foreground leaves whip past closer than the runner; wind streaks above full speed.
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const T = land.T, gap = 760, fxOff = cx * z * 1.55;
    for (let i = Math.floor((fxOff - 200) / gap); i * gap < fxOff + W + 200; i++) {
      const s = Math.sin(i * 127.1) * .5 + .5, X = i * gap + s * 420 - fxOff, Y = H + 14; g.fillStyle = T.near[1]; g.globalAlpha = .92;
      for (let j = -3; j <= 3; j++) { const l = (70 + s * 55) * (1 - Math.abs(j) * .12); g.beginPath(); g.moveTo(X + j * 7 - 8, Y); g.quadraticCurveTo(X + j * 14, Y - l * .7, X + j * 25, Y - l); g.quadraticCurveTo(X + j * 14 + 12, Y - l * .4, X + j * 7 + 8, Y); g.fill(); }
    }
    const wind = calm ? 0 : clamp((v - 8.5) / 5, 0, 1);
    if (wind) {
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineCap = 'round'; const dir = (p.x - p.px) || 1, ang = Math.atan2(p.y - p.py, dir), len = 60 + v * 9;
      for (let i = 0; i < 11; i++) { const s = Math.sin((i + 1) * 78.23) * .5 + .5, span = W + 500, X = span - ((clock + a) * (26 + s * 22) + i * 331) % span - 250, Y = H * ((i * .618 + Math.floor(((clock + a) * (26 + s * 22) + i * 331) / span) * .37) % 1); g.globalAlpha = wind * (.12 + s * .3); g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(ang) * len, Y + Math.sin(ang) * len * .6); g.stroke(); }
      g.globalAlpha = 1;
    }
  }

  const shown = {};
  function put(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
  function hud() { put('hTime', clockText(sim.time)); put('hRings', String(sim.count)); put('hGems', `${sim.gemCount}/3`); $('hRings').classList.toggle('empty', !sim.count); }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = lastT ? Math.min(.1, (now - lastT) / 1000) : 0; lastT = now;
    if (state !== 'pause') {
      acc += dt * 60;
      // Snap near-60 Hz displays to one step per frame so motion never judders.
      if (Math.abs(acc - 1) < .12) acc = 1;
      for (let n = 0; acc >= 1 && n < 6; n++) { tick(); acc--; if (state === 'pause') break; }
      if (acc >= 1) acc = 0;
    }
    render(acc); if (state === 'play') hud();
  }

  // ---- wiring ------------------------------------------------------------
  function muted(m) { Sound.setMuted(m); $('waves').style.opacity = m ? 0 : 1; store.set('mute', m); }
  $('setup').addEventListener('submit', e => { e.preventDefault(); play($('seed').value || Level.randomSeed()); });
  $('bShuffle').onclick = () => { Sound.start(); Sound.sfx('tick'); load(Level.randomSeed()); $('seed').value = level.seed; drawMap(); };
  $('seed').addEventListener('focus', () => $('seed').select());
  $('seed').addEventListener('input', () => { clearTimeout(titleHold); titleHold = setTimeout(() => { const s = Level.cleanSeed($('seed').value); if (state === 'title' && s && s !== level.seed) { load(s); drawMap(); } }, 250); });
  $('auto').checked = autoRun; $('auto').onchange = e => { autoRun = e.target.checked; store.set('auto', autoRun); };
  $('bPause').onclick = pause; $('bResume').onclick = resume; $('bMute').onclick = () => muted(!Sound.muted);
  $('bRestart').onclick = () => { Sound.suspend(false); play(); }; $('bQuit').onclick = () => { Sound.suspend(false); home(); };
  $('bAgain').onclick = () => play(); $('bNext').onclick = () => play(Level.randomSeed()); $('bHome').onclick = home;
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('blur', clearKeys); addEventListener('resize', resize);
  const hashSeed = () => { let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch { /* malformed */ } return Level.cleanSeed(h); };
  addEventListener('hashchange', () => { const s = hashSeed(); if (s && s !== level.seed) { load(s); home(); } });

  resize(); load(hashSeed() || Level.randomSeed()); muted(store.get('mute', false)); $('seed').value = level.seed; drawMap();
  window.game = { get sim() { return sim; }, get level() { return level; }, get state() { return state; }, get cam() { return cam; }, step(n) { for (let i = 0; i < n; i++) tick(); } };
  requestAnimationFrame(frame);
})();

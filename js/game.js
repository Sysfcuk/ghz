// Glue: loop, camera, input, effects and screens.
(function () {
  const $ = id => document.getElementById(id), TAU = Math.PI * 2;
  const cv = $('game'), g = cv.getContext('2d', { alpha: false });
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('dillo.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('dillo.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

  let W, H, vw, vh, level, sim, back, land, state = 'title', fx = [], cam, clock = 0, spin = 0, acc = 0, lastT = 0, titleHold = 0, sag, frame16 = 0, past = [], streaks = [], shake = 0, lofty = 0;
  let autoRun = store.get('auto', false);

  // ---- setup -------------------------------------------------------------
  // The game draws at Mega Drive scale and the browser enlarges it by a whole number of screen pixels.
  function resize() {
    W = innerWidth; H = innerHeight; const dpr = devicePixelRatio || 1, tall = H > W;
    const k = Math.max(1, Math.floor(tall ? W * dpr / 320 : Math.min(H * dpr / 216, W * dpr / 320)));
    vw = Math.ceil(W * dpr / k); vh = Math.ceil(H * dpr / k);
    cv.width = vw; cv.height = vh; cv.style.width = vw * k / dpr + 'px'; cv.style.height = vh * k / dpr + 'px';
    g.imageSmoothingEnabled = false; drawMap();
  }
  function load(seed) {
    const theme = level?.theme;
    level = Level.generate(seed); land?.free(); land = new Art.Terrain(level);
    if (!back || theme !== level.theme) { back?.free(); back = new Art.Backdrop(level); }
    try { history.replaceState(null, '', '#' + level.seed.toLowerCase()); } catch { /* sandboxed */ }
    reset();
  }
  function reset() {
    sim = new Sim(level); fx = []; past = []; streaks = []; lofty = spin = shake = acc = frame16 = 0;
    cam = { x: sim.p.x, y: sim.p.y, px: sim.p.x, py: sim.p.y, hold: 0, look: 0, tilt: 0, kick: 0, rise: 0 }; sag = { b: null, x: 0, d: 0 };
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
    const best = store.get('best4', {}), old = best[level.seed], isBest = !old || sim.time < old;
    if (isBest) { best[level.seed] = sim.time; const k = Object.keys(best); if (k.length > 300) delete best[k[0]]; store.set('best4', best); }
    // Rank on average pace, with gems able to lift it.
    const pace = level.goal.x / sim.time + sim.gemCount * .35 + Math.min(1, sim.count / 250);
    $('rank').textContent = pace > 14.2 ? 'S' : pace > 13.5 ? 'A' : pace > 11 ? 'B' : 'C';
    $('oSeed').textContent = `${level.seed}${isBest && old ? ', new best time' : ''}`;
    $('oTime').textContent = clockText(sim.time); $('oBest').textContent = clockText(isBest ? sim.time : old);
    $('oRings').textContent = `${sim.count} of ${level.rings.length}`; $('oGems').textContent = `${sim.gemCount} of 3`; $('oTop').textContent = `${mph(sim.topSpeed)} mph`;
    show('over');
  }
  function drawMap() {
    const c = $('map'), w = c.clientWidth, h = c.clientHeight; if (!w || !level) return;
    c.width = w * 2; c.height = h * 2; const m = c.getContext('2d'), T = Art.THEMES[level.theme]; m.scale(2, 2);
    const v = m.createLinearGradient(0, 0, 0, h); v.addColorStop(0, T.sky[1]); v.addColorStop(1, T.sky[2]); m.fillStyle = v; m.fillRect(0, 0, w, h);
    const G = level.goal, X = x => x / G.x * w, lanes = level.paths.filter(p => !p.wall && p.lane >= 0);
    let lo = Infinity, hi = -Infinity; for (const p of lanes) for (let i = 0; i < p.X.length; i++) if (p.X[i] > -20 && p.X[i] < G.x + 20) { lo = Math.min(lo, p.Y[i]); hi = Math.max(hi, p.Y[i]); }
    const Y = y => 8 + (y - lo) / (hi - lo) * (h - 18), trace = p => { let on = false; for (let i = 0; i < p.X.length; i += 4) if (!Level.open(p.K[i])) { on ? m.lineTo(X(p.X[i]), Y(p.Y[i])) : m.moveTo(X(p.X[i]), Y(p.Y[i])); on = true; } };
    m.beginPath(); m.moveTo(X(-1700), h); m.lineTo(X(-1700), Y(0)); for (const p of lanes) if (p.type === 'main') for (let i = 0; i < p.X.length; i += 4) if (!Level.open(p.K[i])) m.lineTo(X(p.X[i]), Y(p.Y[i])); m.lineTo(w + 90, h); m.fillStyle = T.soil[0]; m.fill();
    m.lineJoin = m.lineCap = 'round'; for (const p of lanes) { m.beginPath(); trace(p); m.lineWidth = p.type === 'main' ? 2.6 : 2; m.strokeStyle = p.type === 'main' ? T.grass[1] : T.grass[0]; m.stroke(); }
    m.lineWidth = 1.8; m.strokeStyle = '#fff'; for (const l of level.loops) { m.beginPath(); m.arc(X(l.x), Y(l.y) - 4, l.r > 120 ? 4.5 : 3, 0, TAU); m.stroke(); }
    m.fillStyle = '#0a8f9c'; for (const q of level.gems) { m.beginPath(); m.arc(X(q.x), Y(q.y), 3, 0, TAU); m.fill(); }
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

  // Left half is a direction pad that follows the thumb, right half is Jump: no need to look down at the buttons.
  let mid = { x: 0, y: 0 };
  function zone(e, old) {
    const X = e.clientX, Y = e.clientY;
    if (old ? old.side !== 'move' : X >= W * .5) return old || { side: 'act', key: 'jump' };
    if (!old) { const r = $('stick').getBoundingClientRect(); mid = { x: r.left + r.width / 2, y: r.top + 40 }; if (Math.hypot(X - mid.x, Y - mid.y) > 105) mid = { x: X - 36, y: Y }; }
    mid.x = clamp(mid.x, X - 80, X + 80); mid.y = clamp(mid.y, Y - 90, Y + 40);
    const dx = X - mid.x, dy = Y - mid.y;
    return { side: 'move', key: dy > 30 && dy > Math.abs(dx) * .9 ? 'down' : dx < 0 ? 'left' : 'right' };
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
    if (autoRun && !i.left && !i.down) i.right = true;
    return i;
  }

  // ---- effects -----------------------------------------------------------
  const spark = (kind, x, y, life = 20, vx = 0, vy = 0) => fx.push({ kind, x, y, vx, vy, life, max: life });
  const buzz = ms => { try { navigator.vibrate?.(ms); } catch { /* unsupported */ } };
  function react(e) {
    const p = sim.p, live = state === 'play';
    if (live) Sound.sfx(e.type);
    switch (e.type) {
      case 'ring': spark('glint', e.x, e.y); break;
      case 'gem': spark('glint', e.x - 8, e.y); spark('glint', e.x + 9, e.y - 7, 28); if (live) say('Gem!'); break;
      case 'pop': case 'box': spark('boom', e.x, e.y, 26); if (live) buzz(12); break;
      case 'shoes': if (live) { say('Speed shoes!'); Sound.tempo(1.25); } break;
      case 'shoesOff': if (live) Sound.tempo(p.boost ? 1.1 : 1); break;
      case 'boost': cam.kick = 1; shake = 10; spark('ring', p.x, p.y, 22, p.vx * .2); for (let i = 0; i < 12; i++) spark('leaf', p.x, p.y + 14, 26, -p.face * (1 + i % 5), -i * .35); if (live) { buzz(25); if (!p.shoes) { Sound.tempo(1.1); if (sim.boosts === 1) say('Boost!'); } } break;
      case 'boostOff': if (live) Sound.tempo(1); break;
      case 'shield': if (live) say('Shield!'); break;
      case 'hundred': if (live) say(`${sim.count} rings!`); break;
      case 'launch': cam.hold = 16; for (let i = 0; i < 4; i++) spark('dust', p.x - p.face * 8 * i, p.y + 14, 14 + i * 3, -p.face, -.4); break;
      case 'skid': case 'rev': spark('dust', p.x + (e.type === 'rev' ? -p.face * 14 : p.face * 6), p.y + 14, 16, -p.face * .8, -.4); break;
      case 'hurt': case 'bonk': shake = 8; if (live) { buzz(50); Sound.tempo(1); } break;
      case 'slam': for (let i = -2; i < 3; i++) spark('dust', p.x + i * 7, p.y + 15, 16, i * .7, -.3); break;
      case 'goal': if (live) Sound.stop(); break;
    }
  }
  // Bridges dip most in the middle, and in a V centred on whoever is standing there.
  function dip(b, x) {
    if (sag.b !== b) return 0;
    const at = clamp((sag.x - b.x0) / (b.x1 - b.x0), .001, .999), t = clamp((x - b.x0) / (b.x1 - b.x0), 0, 1);
    return sag.d * 14 * Math.sin(Math.PI * at) * Math.sin(Math.PI / 2 * (t < at ? t / at : (1 - t) / (1 - at)));
  }
  // Everything that streams off the runner at speed: ribbon, spray, clippings, lines in the air.
  function trails(v) {
    const p = sim.p, go = sim.speed();
    past.unshift([p.x, p.y, p.ball, p.boost]); if (past.length > 16) past.pop();
    const pool = p.grounded && p.path.lane === 0 && !p.kind && level.wet.find(w => p.x > w.x0 && p.x < w.x1);
    if (pool && v > 2) { if (clock % 8 === 0 && state === 'play') Sound.sfx('splash'); for (let i = 0; i < (v > 7 ? 3 : 1); i++) spark('drop', p.x - p.face * 6, p.y + 12, 26, -p.face * Math.random() * v * .35 + (Math.random() - .5) * 2, -1 - Math.random() * Math.min(5, v * .5)); }
    else if (p.grounded && v > 6.5 && !p.kind && clock % 2) spark('leaf', p.x - p.face * 8, p.y + 15, 20, -p.face * (1 + Math.random() * 2), -1 - Math.random() * 2.4);
    for (const f of level.falls) if (f.front && Math.abs(f.x - p.x) < f.w / 2 + 6 && p.y > f.y0 && p.y < f.y1) { if (!f.in && state === 'play') Sound.sfx('splash'); f.in = 14; for (let i = 0; i < 4; i++) spark('drop', p.x, p.y - 8, 34, p.face * (1 + Math.random() * v * .5), -Math.random() * 4); } else if (f.in) f.in--;
    if (go > 9 && Math.random() < (go - 8) * .11) streaks.push({ x: p.vx < 0 && !p.grounded || p.face < 0 ? -80 : vw + 10, y: Math.random() * vh * .8, w: 26 + Math.random() * go * 5, v: -p.face * (go * 1.5 + 8) });
    for (const s of streaks) s.x += s.v; if (streaks.length) streaks = streaks.filter(s => s.x > -160 && s.x < vw + 90);
  }
  function tick() {
    clock++;
    let inp;
    if (state === 'title') { inp = autopilot(sim); if (sim.done && sim.frame > sim.doneAt + 200) { reset(); return; } }
    else inp = state === 'over' ? {} : input();
    sim.step(inp);
    for (const e of sim.events) react(e);
    sim.events.length = 0;
    const p = sim.p;
    for (const f of fx) { f.x += f.vx; f.y += f.vy; if (f.kind === 'drop' || f.kind === 'leaf') f.vy += .16; f.life--; }
    if (fx.length) fx = fx.filter(f => f.life > 0);
    spin = sim.done ? Math.max(0, 1 - (sim.frame - sim.doneAt) / 95) ** 2 * -26 + Math.PI : 0;
    // Poses hold for a whole number of frames, fewer the faster you go.
    const v = Math.abs(p.grounded ? p.g : p.vx);
    frame16 += 1 / Math.max(1, Math.floor((p.ball ? 5 : 8) - v));

    const on = p.grounded && level.bridges.find(b => p.x > b.x0 && p.x < b.x1 && Math.abs(p.y + 18 - b.y) < 6);
    if (on) { sag.b = on; sag.x = p.x; sag.d += (1 - sag.d) * .15; } else sag.d *= .85;

    trails(v);

    // Camera: locked on, a little slack sideways, more in the air. The faster you go the further ahead it looks,
    // and it lets you surge forward for a moment when a boost kicks in.
    const c = cam, vx = p.x - p.px; c.px = c.x; c.py = c.y;
    const see = clamp((Math.abs(vx) - 5) * 11, 0, vw * .19) * Math.sign(vx); c.look += clamp(see - c.look, -1.6, 1.6);
    const dip2 = p.grounded ? clamp((p.y - p.py) * 7, -46, 60) : clamp(p.vy * 5, -10, 64); c.tilt += clamp(dip2 - c.tilt, -1.8, 1.8);
    // Low road: look up at the others. High road: look down on them.
    const lane = p.grounded && p.path.lane >= 0 ? p.path.lane : 1, part = level.splits.filter(x => x < p.x).length;
    if (lane === 2 && lofty !== part) { lofty = part; if (state === 'play') say('High road!'); } c.rise += clamp([.1, 0, -.07][lane] - c.rise, -.0012, .0012);
    if (c.kick) c.kick = c.kick < 46 ? c.kick + 1 : 0;
    if (shake) shake--;
    if (c.hold) c.hold--;
    else { const dx = p.x - c.x; c.x += clamp(dx > 0 ? dx : dx < -16 ? dx + 16 : 0, -24, 24); }
    if (sim.done) c.x = Math.min(c.x, Math.max(c.px, level.goal.x + 40));
    const dy = p.y - c.y;
    if (p.grounded) { const m = Math.abs(p.g) < 6 ? 6 : 20; c.y += Math.abs(dy) < 2 ? dy : clamp(dy * .36, -m, m); }
    else if (Math.abs(dy) > 32) c.y += clamp(dy - Math.sign(dy) * 32, -20, 20);
    if (clock % 5 === 0) Sound.wind(state === 'play' ? sim.speed() : 0);
    if (state === 'play' && sim.done && sim.frame > sim.doneAt + 130) finish();
  }

  // ---- drawing: whole pixels only ----------------------------------------
  function render(a) {
    const p = sim.p, tall = vh > vw, at = tall ? (state === 'title' ? .42 : .57 + cam.rise) : .56 + cam.rise * .6;
    const surge = cam.kick ? 44 * Math.sin(Math.PI * cam.kick / 46) : 0, ahead = cam.look - surge * p.face;
    const x0 = Math.round(mix(cam.px, cam.x, a) + ahead - vw * (tall ? .42 : .45)), y0 = Math.round(mix(cam.py, cam.y, a) + cam.tilt * (tall ? 1 : .7) - vh * at) + (shake ? (shake & 2) - 1 : 0), x1 = x0 + vw, y1 = y0 + vh;
    const seen = (x, r) => x > x0 - r && x < x1 + r, high = (a, b) => b > y0 && a < y1;
    g.setTransform(1, 0, 0, 1, 0, 0);
    back.draw(g, x0, clock, vw, vh, clamp((cam.y - level.top) / (level.bottom - level.top), 0, 1));
    g.setTransform(1, 0, 0, 1, -x0, -y0);
    land.prepare(x0, x1, p.face); if (clock % 60 === 0) land.tidy(x0 - 1500);

    // Behind the ground
    land.drawBack(g);
    for (const f of level.falls) if (!f.front && seen(f.x, f.w) && high(f.y0, f.y1)) land.fall(g, f, clock);
    for (const q of level.posts) if (seen(q.x, 60)) Art.decor(g, { type: 'post', x: q.x, y: q.y, f: 1 }, 0);
    for (const t of level.tubes) if (seen(t.path.X[t.from] + 120, 280)) land.drawTube(g, t, false);
    for (const l of level.loops) if (seen(l.x, l.r + 40)) land.drawLoop(g, l, false);
    for (const d of level.decor) if (!d.front && seen(d.x, 60) && high(d.y - 130, d.y)) Art.decor(g, d, clock);
    for (const f of sim.foes) if (f.type === 'fish' && !f.dead && seen(f.x, 30)) Art.foe(g, f, clock);
    land.drawFront(g, x0, x1, y1, sim.crumbling);

    // On it
    for (const f of level.falls) if (!f.front && seen(f.x, f.w) && high(f.y1 - 20, f.y1 + 10)) land.foam(g, f, clock);
    for (const b of level.bridges) if (b.x1 > x0 && b.x0 < x1) { land.ripples(g, b, clock); land.bridge(g, b, wx => dip(b, wx)); }
    for (const m of level.movers) if (seen(m.X[0], 200)) land.mover(g, m, sim.frame);
    for (const s of sim.springs) if (seen(s.x, 30)) Art.spring(g, s);
    for (const b of sim.boxes) if (seen(b.x, 30)) Art.box(g, b, clock);
    if (seen(level.goal.x, 60)) Art.goal(g, level.goal, spin);
    for (const r of sim.rings) if (!r.got && seen(r.x, 12) && high(r.y - 12, r.y + 12)) Art.ring(g, r.x, r.y, clock);
    for (const r of sim.loose) if (r.life > 60 || r.life & 4) Art.ring(g, r.x, r.y, clock * 2);
    for (const q of sim.gems) if (!q.got && seen(q.x, 30)) Art.gem(g, q.x, q.y, clock);
    for (const f of sim.foes) if (!f.dead && f.y !== undefined && f.type !== 'fish' && seen(f.x, 30)) Art.foe(g, f, clock);

    // The runner
    const x = mix(p.px, p.x, a), y = mix(p.py, p.y, a) + (sag.b && p.grounded ? dip(sag.b, x) : 0), go = sim.speed();
    if (go > 6.5 && past.length > 3) ribbon(go);
    if (!p.safe || p.hurt || clock & 4) {
      const v = Math.abs(p.g), rush = p.boost && v > 9 ? 'boost' : 'run', mode = p.charge ? 'rev' : p.ball ? 'ball' : p.duck ? 'duck' : p.hurt ? 'hurt' : !p.grounded ? (p.sprung ? 'air' : v >= 6 ? rush : 'walk') : p.skid ? 'skid' : v >= 6 ? rush : v > .1 ? 'walk' : 'idle';
      const n = { walk: 6, run: 4, boost: 4, ball: 8, rev: 4 }[mode] || 1, f = mode === 'rev' ? (clock >> 1) % 4 : Math.floor(frame16) % n;
      if (p.boost && past.length > 9) for (const i of [9, 5]) { g.globalAlpha = .34; Art.hero(g, past[i][0], past[i][1], { mode, frame: f, a: p.a, face: p.face }); } g.globalAlpha = 1;
      Art.hero(g, x, y, { mode, frame: f, a: p.a, face: p.face, sprung: p.sprung, cheer: sim.done && mode === 'idle' });
      if (p.boost && go > 9) Art.bow(g, x, y, Math.atan2(p.y - p.py, p.x - p.px), clock);
    }
    if (p.shield && clock & 1) Art.shield(g, Math.round(x), Math.round(y), clock);

    // In front of the runner
    for (const w of level.wet) if (w.x1 > x0 && w.x0 < x1) land.stream(g, w, x0, x1, clock);
    for (const f of level.falls) if (f.front && seen(f.x, f.w)) { land.fall(g, f, clock); land.foam(g, f, clock); }
    for (const t of level.tubes) if (seen(t.path.X[t.from] + 120, 280)) land.drawTube(g, t, true);
    for (const l of level.loops) if (seen(l.x, l.r + 40) && p.path === l.path && p.s > (l.path.S[l.from] + l.path.S[l.to]) / 2 && p.s < l.path.S[l.to] + 200) land.drawLoop(g, l, true);
    for (const d of level.decor) if (d.front && seen(d.x, 30) && high(d.y - 40, d.y)) Art.decor(g, d, clock);
    for (const f of fx) {
      const k = 1 - f.life / f.max, X = Math.round(f.x), Y = Math.round(f.y);
      if (f.kind === 'boom') Art.boom(g, f.x, f.y, k);
      else if (f.kind === 'dust') { const r = 2 + (k * 3 | 0); g.fillStyle = '#ffffdb'; g.fillRect(X - r, Y - r, r * 2, r * 2 - 2); g.fillRect(X - r + 1, Y - r - 1, r * 2 - 2, r * 2); }
      else if (f.kind === 'drop') { const r = k < .5 ? 3 : 2; g.fillStyle = f.max & 2 ? land.pale : '#ffffff'; g.fillRect(X, Y, r, r); }
      else if (f.kind === 'leaf') { g.fillStyle = land.T.grass[f.life >> 3 & 1]; g.fillRect(X, Y, f.life & 4 ? 3 : 2, 2); }
      else if (f.kind === 'ring') { const r = 10 + k * 74; g.strokeStyle = k < .5 ? '#ffffff' : land.pale; g.lineWidth = Math.ceil(6 * (1 - k)); g.beginPath(); g.ellipse(X, Y, r * .45, r, 0, 0, TAU); g.stroke(); }
      else { const r = [2, 5, 7, 4, 2][k * 5 | 0]; g.fillStyle = '#ffffb6'; g.fillRect(X - r, Y, r * 2 + 1, 1); g.fillRect(X, Y - r, 1, r * 2 + 1); g.fillRect(X - 1, Y - 1, 3, 3); }
    }

    // Right in front of the lens
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = 'rgba(255,255,255,.6)'; for (const s of streaks) g.fillRect(Math.round(s.x), Math.round(s.y), Math.round(s.w), s.w > 70 ? 2 : 1);
    back.front(g, x0, vw, vh);
  }
  // A tapering streak along the last few positions, so loops and jumps draw themselves in light.
  function ribbon(go) {
    const n = Math.min(past.length - 1, Math.round(go * 1.05)), hot = past[0][3];
    for (const [w, c, al] of [[1, hot ? '#49b6ff' : '#ff6d24', .42], [.5, hot ? '#ffffff' : '#ffdb49', .7]]) {
      g.fillStyle = c; g.globalAlpha = al;
      for (let i = n; i > 0; i--) {
        const [ax, ay] = past[i], [bx, by] = past[i - 1], d = Math.hypot(bx - ax, by - ay); if (d > 60) continue;
        for (let j = 0; j < d; j += 3) { const t = 1 - (i - j / d) / n, r = Math.max(1, Math.round((past[0][2] ? 13 : 11) * w * t)), X = Math.round(ax + (bx - ax) * j / d), Y = Math.round(ay + (by - ay) * j / d) + 2; if (Math.abs(bx - ax) > Math.abs(by - ay)) g.fillRect(X, Y - r, 3, r * 2); else g.fillRect(X - r, Y, r * 2, 3); }
      }
    }
    g.globalAlpha = 1;
  }

  const shown = {};
  function put(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
  function hud() { put('hTime', clockText(sim.time)); put('hRings', String(sim.count)); put('hGems', `${sim.gemCount}/3`); $('hRings').classList.toggle('empty', !sim.count);
    const m = Math.round(sim.pace * 20); if (shown.pace !== m) { shown.pace = m; $('hPace').style.transform = `scaleX(${m / 20})`; $('hBoost').classList.toggle('on', m === 20); }
  }
  let beat = 1, resized = false;             // beat: game steps per screen refresh, averaged
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = lastT ? Math.min(.1, (now - lastT) / 1000) : 0; lastT = now;
    if (dt && dt < .05) beat += (dt * 60 - beat) * .06;
    // On a 60 Hz screen take whole steps, so motion never judders. On anything faster, draw in between steps.
    const locked = Math.abs(beat - 1) < .1;
    if (state !== 'pause') {
      acc = locked ? Math.max(1, Math.round(dt * 60)) : acc + dt * 60;
      for (let n = 0; acc >= 1 && n < 4; n++) { tick(); acc--; if (state === 'pause') break; }
      if (acc >= 1) acc = 0;
    }
    if (state === 'pause' && !resized) return;
    resized = false; render(locked ? 1 : acc); if (state === 'play') hud();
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
  addEventListener('blur', clearKeys); addEventListener('resize', () => { resize(); resized = true; });
  const hashSeed = () => { let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch { /* malformed */ } return Level.cleanSeed(h); };
  addEventListener('hashchange', () => { const s = hashSeed(); if (s && s !== level.seed) { load(s); home(); } });

  resize(); load(hashSeed() || Level.randomSeed()); muted(store.get('mute', false)); $('seed').value = level.seed; drawMap();
  window.game = { get sim() { return sim; }, get level() { return level; }, get state() { return state; }, get cam() { return cam; }, step(n) { for (let i = 0; i < n; i++) tick(); }, draw: () => render(1) };
  requestAnimationFrame(frame);
})();

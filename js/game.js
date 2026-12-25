// Glue: loop, camera, input, effects and screens.
(function () {
  const $ = id => document.getElementById(id), TAU = Math.PI * 2;
  const cv = $('game'), g = cv.getContext('2d', { alpha: false });
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('dillo.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('dillo.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };

  let W, H, vw, vh, level, sim, back, land, state = 'title', fx = [], cam, clock = 0, spin = 0, acc = 0, lastT = 0, titleHold = 0, sag, frame16 = 0;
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
    sim = new Sim(level); fx = []; spin = 0; acc = 0; frame16 = 0;
    cam = { x: sim.p.x, y: sim.p.y, px: sim.p.x, py: sim.p.y, hold: 0 }; sag = { b: null, x: 0, d: 0 };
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
    const best = store.get('best3', {}), old = best[level.seed], isBest = !old || sim.time < old;
    if (isBest) { best[level.seed] = sim.time; const k = Object.keys(best); if (k.length > 300) delete best[k[0]]; store.set('best3', best); }
    // Rank on average pace, with gems able to lift it.
    const pace = level.goal.x / sim.time + sim.gemCount * .35 + Math.min(1, sim.count / 150);
    $('rank').textContent = pace > 7.6 ? 'S' : pace > 6.6 ? 'A' : pace > 5.4 ? 'B' : 'C';
    $('oSeed').textContent = `${level.seed}${isBest && old ? ', new best time' : ''}`;
    $('oTime').textContent = clockText(sim.time); $('oBest').textContent = clockText(isBest ? sim.time : old);
    $('oRings').textContent = `${sim.count} of ${level.rings.length}`; $('oGems').textContent = `${sim.gemCount} of 3`; $('oTop').textContent = `${mph(sim.topSpeed)} mph`;
    show('over');
  }
  function drawMap() {
    const c = $('map'), w = c.clientWidth, h = c.clientHeight; if (!w || !level) return;
    c.width = w * 2; c.height = h * 2; const m = c.getContext('2d'), T = Art.THEMES[level.theme]; m.scale(2, 2);
    const v = m.createLinearGradient(0, 0, 0, h); v.addColorStop(0, T.sky[1]); v.addColorStop(1, T.sky[2]); m.fillStyle = v; m.fillRect(0, 0, w, h);
    const G = level.goal, sx = w / G.x, flat = (x, y) => y, raw = [];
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
      case 'shoesOff': if (live) Sound.tempo(1); break;
      case 'shield': if (live) say('Shield!'); break;
      case 'launch': cam.hold = 16; for (let i = 0; i < 4; i++) spark('dust', p.x - p.face * 8 * i, p.y + 14, 14 + i * 3, -p.face, -.4); break;
      case 'skid': case 'rev': spark('dust', p.x + (e.type === 'rev' ? -p.face * 14 : p.face * 6), p.y + 14, 16, -p.face * .8, -.4); break;
      case 'hurt': case 'bonk': if (live) buzz(50); break;
      case 'goal': if (live) Sound.stop(); break;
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
    const p = sim.p;
    for (const f of fx) { f.x += f.vx; f.y += f.vy; f.life--; }
    if (fx.length) fx = fx.filter(f => f.life > 0);
    spin = sim.done ? Math.max(0, 1 - (sim.frame - sim.doneAt) / 95) ** 2 * -26 + Math.PI : 0;
    // Poses hold for a whole number of frames, fewer the faster you go.
    const v = Math.abs(p.grounded ? p.g : p.vx);
    frame16 += 1 / Math.max(1, Math.floor((p.ball ? 5 : 8) - v));

    const on = p.grounded && level.bridges.find(b => p.x > b.x0 && p.x < b.x1 && Math.abs(p.y + 18 - b.y) < 6);
    if (on) { sag.b = on; sag.x = p.x; sag.d += (1 - sag.d) * .15; } else sag.d *= .85;

    // Camera, as in the original: locked on, 16 px of slack sideways, 32 either way in the air, never more than 16 px a frame.
    const c = cam; c.px = c.x; c.py = c.y;
    if (c.hold) c.hold--;
    else { const dx = p.x - c.x; c.x += clamp(dx > 0 ? dx : dx < -16 ? dx + 16 : 0, -16, 16); }
    if (sim.done) c.x = Math.min(c.x, Math.max(c.px, level.goal.x + 40));
    const dy = p.y - c.y;
    if (p.grounded) { const m = Math.abs(p.g) < 8 ? 6 : 16; c.y += clamp(dy, -m, m); }
    else if (Math.abs(dy) > 32) c.y += clamp(dy - Math.sign(dy) * 32, -16, 16);
    if (state === 'play' && sim.done && sim.frame > sim.doneAt + 130) finish();
  }

  // ---- drawing: whole pixels only ----------------------------------------
  function render(a) {
    const p = sim.p, tall = vh > vw, at = state === 'title' && tall ? .4 : tall ? .52 : .52;
    const x0 = Math.round(mix(cam.px, cam.x, a) - vw * (tall ? .42 : .45)), y0 = Math.round(mix(cam.py, cam.y, a) - vh * at), x1 = x0 + vw, y1 = y0 + vh, seen = (x, r) => x > x0 - r && x < x1 + r;
    g.setTransform(1, 0, 0, 1, 0, 0);
    back.draw(g, x0, clock, vw, vh, Math.round(28 * clamp((cam.y - level.top) / (level.bottom - level.top), 0, 1)));
    g.setTransform(1, 0, 0, 1, -x0, -y0);

    for (const t of level.tubes) if (seen(t.path.X[t.from] + 120, 260)) land.drawTube(g, t, false);
    for (const l of level.loops) if (seen(l.x, l.r + 40)) land.drawLoop(g, l, false);
    for (const d of level.decor) if (seen(d.x, 60)) Art.decor(g, d, clock);
    for (const f of sim.foes) if (f.type === 'fish' && !f.dead && seen(f.x, 30)) Art.foe(g, f, clock);
    land.draw(g, x0, x1, y1, sim.crumbling);
    for (const b of level.bridges) if (b.x1 > x0 && b.x0 < x1) land.bridge(g, b, wx => dip(b, wx));
    for (const s of sim.springs) if (seen(s.x, 30)) Art.spring(g, s);
    for (const b of sim.boxes) if (seen(b.x, 30)) Art.box(g, b, clock);
    if (seen(level.goal.x, 60)) Art.goal(g, level.goal, spin);
    for (const r of sim.rings) if (!r.got && seen(r.x, 12)) Art.ring(g, r.x, r.y, clock);
    for (const r of sim.loose) if (r.life > 60 || r.life & 4) Art.ring(g, r.x, r.y, clock * 2);
    for (const q of sim.gems) if (!q.got && seen(q.x, 30)) Art.gem(g, q.x, q.y, clock);
    for (const f of sim.foes) if (!f.dead && f.y !== undefined && f.type !== 'fish' && seen(f.x, 30)) Art.foe(g, f, clock);

    const x = mix(p.px, p.x, a), y = mix(p.py, p.y, a) + (sag.b && p.grounded ? dip(sag.b, x) : 0);
    if (!p.safe || p.hurt || clock & 4) {
      const v = Math.abs(p.g), mode = p.charge ? 'rev' : p.ball ? 'ball' : p.duck ? 'duck' : p.hurt ? 'hurt' : !p.grounded ? (p.sprung ? 'air' : v >= 6 ? 'run' : 'walk') : p.skid ? 'skid' : v >= 6 ? 'run' : v > .1 ? 'walk' : 'idle';
      const n = { walk: 6, run: 4, ball: 8, rev: 4 }[mode] || 1, f = mode === 'rev' ? (clock >> 1) % 4 : Math.floor(frame16) % n;
      if (p.shoes && clock & 2) { const back = 10; Art.hero(g, x - (p.x - p.px) * back / 4, y - (p.y - p.py) * back / 4, { mode, frame: f, a: p.a, face: p.face }); }
      Art.hero(g, x, y, { mode, frame: f, a: p.a, face: p.face, sprung: p.sprung, cheer: sim.done && mode === 'idle' });
    }
    if (p.shield && clock & 1) Art.shield(g, Math.round(x), Math.round(y), clock);
    for (const t of level.tubes) if (seen(t.path.X[t.from] + 120, 260)) land.drawTube(g, t, true);
    for (const l of level.loops) if (seen(l.x, l.r + 40) && p.path === l.path && p.s > (l.path.S[l.from] + l.path.S[l.to]) / 2) land.drawLoop(g, l, true);
    for (const f of fx) {
      const k = 1 - f.life / f.max;
      if (f.kind === 'boom') Art.boom(g, f.x, f.y, k);
      else if (f.kind === 'dust') { const r = 2 + (k * 3 | 0); g.fillStyle = '#ffffdb'; g.fillRect(Math.round(f.x) - r, Math.round(f.y) - r, r * 2, r * 2 - 2); g.fillRect(Math.round(f.x) - r + 1, Math.round(f.y) - r - 1, r * 2 - 2, r * 2); }
      else { const r = [2, 5, 7, 4, 2][k * 5 | 0], X = Math.round(f.x), Y = Math.round(f.y); g.fillStyle = '#ffffb6'; g.fillRect(X - r, Y, r * 2 + 1, 1); g.fillRect(X, Y - r, 1, r * 2 + 1); g.fillRect(X - 1, Y - 1, 3, 3); }
    }
  }

  const shown = {};
  function put(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
  function hud() { put('hTime', clockText(sim.time)); put('hRings', String(sim.count)); put('hGems', `${sim.gemCount}/3`); $('hRings').classList.toggle('empty', !sim.count); }
  let even = true, resized = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = lastT ? Math.min(.1, (now - lastT) / 1000) : 0; lastT = now;
    if (state !== 'pause') {
      acc += dt * 60;
      // On a 60 Hz screen take exactly one step per picture, so motion never judders.
      even = Math.abs(acc - 1) < .12; if (even) acc = 1;
      for (let n = 0; acc >= 1 && n < 4; n++) { tick(); acc--; if (state === 'pause') break; }
      if (acc >= 1) acc = 0;
    }
    if (state === 'pause' && !resized) return;
    resized = false; render(even ? 1 : acc); if (state === 'play') hud();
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
  window.game = { get sim() { return sim; }, get level() { return level; }, get state() { return state; }, get cam() { return cam; }, step(n) { for (let i = 0; i < n; i++) tick(); } };
  requestAnimationFrame(frame);
})();

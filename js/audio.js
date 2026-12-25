// All sound is synthesised: effects, plus a small sequencer that writes a tune from the level seed.
(function () {
  let ac, master, musicBus, noiseBuf, timer, song, stepAt, stepN, pan = 1, rate = 1, air;
  const Sound = { muted: false, start, sfx, music, stop, suspend, setMuted, wind, tempo(r) { rate = r; } };
  const hz = m => 440 * 2 ** ((m - 69) / 12);

  function start() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = Sound.muted ? 0 : .5;
      const comp = ac.createDynamicsCompressor(); master.connect(comp); comp.connect(ac.destination);
      musicBus = ac.createGain(); musicBus.gain.value = .42; musicBus.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      // Rushing air, always playing, silent until you're moving fast.
      const w = ac.createBufferSource(); air = { f: ac.createBiquadFilter(), g: ac.createGain() }; w.buffer = noiseBuf; w.loop = true; air.f.type = 'bandpass'; air.f.Q.value = .6; air.g.gain.value = 0; w.connect(air.f); air.f.connect(air.g); air.g.connect(master); w.start();
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state !== 'running') ac.resume().catch(() => {});
  }
  function wind(v) { if (!air) return; const k = Math.max(0, Math.min(1, (v - 6) / 10)), t = ac.currentTime; air.g.gain.setTargetAtTime(k * k * .3, t, .12); air.f.frequency.setTargetAtTime(400 + k * 1500, t, .12); }
  function suspend(on) { if (ac) (on ? ac.suspend() : ac.resume()).catch(() => {}); }
  function setMuted(m) { Sound.muted = m; if (ac) master.gain.setTargetAtTime(m ? 0 : .5, ac.currentTime, .02); }

  function tone(f0, f1, t, dur, type, vol, out = master, panTo = 0) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(g);
    if (panTo && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = panTo; g.connect(p); p.connect(out); } else g.connect(out);
    o.start(t); o.stop(t + dur + .02);
  }
  function hiss(t, dur, freq, vol, out = master, type = 'bandpass', to = freq) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); f.Q.value = .8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * .4, dur + .02);
  }

  const FX = {
    jump: t => tone(260, 760, t, .2, 'square', .13),
    ring: t => { pan = -pan; tone(1319, 1319, t, .09, 'triangle', .28, master, pan * .5); tone(1976, 1976, t + .06, .32, 'triangle', .26, master, pan * .5); },
    gem: t => [76, 80, 83, 88, 92].forEach((m, i) => tone(hz(m), hz(m), t + i * .065, .3, 'triangle', .3)),
    spring: t => { tone(180, 900, t, .3, 'sawtooth', .13); tone(360, 1500, t + .03, .24, 'sine', .2); },
    box: t => { hiss(t, .22, 1500, .5, master, 'bandpass', 200); tone(900, 200, t, .14, 'square', .12); },
    hundred: t => [79, 84, 88, 91, 96].forEach((m, i) => tone(hz(m), hz(m), t + i * .06, .25, 'triangle', .26)),
    shoes: t => [72, 76, 79, 84, 88].forEach((m, i) => tone(hz(m), hz(m), t + i * .05, .12, 'square', .12)),
    shield: t => tone(330, 1320, t, .45, 'triangle', .3),
    crumble: t => { for (let i = 0; i < 5; i++) hiss(t + i * .09, .14, 420 - i * 40, .5); },
    pop: t => { hiss(t, .18, 2400, .5, master, 'bandpass', 300); tone(620, 110, t, .16, 'square', .16); },
    roll: t => tone(420, 160, t, .18, 'triangle', .25),
    rev: t => { tone(170, 520, t, .16, 'sawtooth', .1); hiss(t, .1, 1800, .12); },
    launch: t => { hiss(t, .35, 3600, .4, master, 'bandpass', 500); tone(700, 180, t, .25, 'sawtooth', .09); },
    boost: t => { hiss(t, .6, 700, .7, master, 'bandpass', 4200); tone(110, 880, t, .32, 'sawtooth', .16); tone(220, 1760, t + .05, .3, 'square', .07); tone(70, 40, t, .4, 'sine', .6); },
    boostOff: t => tone(500, 180, t, .22, 'triangle', .14),
    splash: t => hiss(t, .22, 1700, .22, master, 'bandpass', 600),
    skid: t => hiss(t, .1, 2900, .16),
    slam: t => tone(120, 45, t, .16, 'sine', .5),
    tube: t => tone(140, 520, t, .5, 'triangle', .22),
    takeoff: t => hiss(t, .7, 500, .3, master, 'bandpass', 1900),
    hurt: t => { for (let i = 0; i < 7; i++) tone(1800 - i * 130, 1500 - i * 130, t + i * .035, .16, 'triangle', .16); hiss(t, .15, 900, .3); },
    bonk: t => tone(300, 70, t, .3, 'square', .15),
    goal: t => [67, 72, 76, 79, 84, 79, 84, 88].forEach((m, i) => tone(hz(m), hz(m), t + i * .11, i === 7 ? .9 : .22, 'square', .12)),
    tick: t => tone(880, 1100, t, .05, 'square', .06),
  };
  function sfx(name) { if (ac && !Sound.muted && FX[name]) FX[name](ac.currentTime); }

  // ---- music: 16 bars of 16ths, verse then chorus, melody grown from two short motifs ----
  function compose(seed) {
    const R = Level.rng(seed + '/song'), root = R.int(57, 64), scale = [0, 2, 4, 5, 7, 9, 11];
    const deg = d => root + 12 * Math.floor(d / 7) + scale[((d % 7) + 7) % 7];
    const verse = R.pick([[0, 5, 3, 4], [0, 3, 0, 4], [0, 2, 3, 4]]), chorus = R.pick([[3, 4, 2, 5], [3, 4, 0, 0], [5, 3, 0, 4]]);
    const motif = () => {
      const out = []; let s = 0, d = R.pick([0, 2, 4]);
      while (s < 16) { const len = R.pick([2, 2, 3, 3, 4]); if (s === 0 || R.chance(.82)) out.push([s, d, Math.min(len, 16 - s)]); s += len; d += R.pick([-2, -1, -1, 1, 1, 2]); d = Math.max(-1, Math.min(8, d)); }
      return out;
    };
    const A = motif(), B = motif(), C = motif(), notes = Array.from({ length: 256 }, () => []);
    for (let bar = 0; bar < 16; bar++) {
      const hot = bar >= 8, ch = (hot ? chorus : verse)[bar % 4], m = hot ? (bar % 2 ? B : C) : (bar % 4 === 3 ? B : A);
      for (const [s, d, len] of m) {
        // Pull strong beats onto chord tones so any motif fits any chord.
        const snap = s % 8 === 0 ? [0, 2, 4, 7][Math.min(3, Math.max(0, Math.round(d / 2)))] + ch : d + ch;
        notes[bar * 16 + s].push(['lead', deg(snap > 8 ? snap - 7 : snap) + 12, len]);
      }
      for (let s = 0; s < 16; s += 2) notes[bar * 16 + s].push(['bass', deg(ch) - 24 + (s % 8 === 6 ? 7 : s % 4 === 2 ? 12 : 0), 1.7]);
      for (let s = 0; s < 16; s++) if (s % 4 === 2 || (hot && s % 2)) notes[bar * 16 + s].push(['arp', deg(ch + [0, 2, 4, 7][s % 4]) + (hot ? 12 : 0), 1]);
    }
    return { notes, spb: 60 / R.int(120, 128) / 4 };
  }
  function music(seed) {
    if (!ac) return;
    stop(); rate = 1; song = compose(seed); stepAt = ac.currentTime + .1; stepN = 0;
    timer = setInterval(tick, 60);
  }
  function stop() { clearInterval(timer); timer = 0; }
  function tick() {
    if (ac.state !== 'running') return;
    if (stepAt < ac.currentTime - .3) stepAt = ac.currentTime + .05;
    while (stepAt < ac.currentTime + .22) {
      const s = stepN % 256, t = stepAt, u = song.spb / rate;
      for (const [v, m, len] of song.notes[s]) {
        if (v === 'lead') { tone(hz(m), hz(m), t, len * u * 1.1, 'square', .13, musicBus); tone(hz(m) * 1.006, hz(m) * 1.006, t, len * u, 'sawtooth', .05, musicBus); }
        else if (v === 'bass') tone(hz(m), hz(m), t, len * u, 'triangle', .5, musicBus);
        else tone(hz(m), hz(m), t, u * .9, 'square', .045, musicBus);
      }
      if (s % 8 === 0) tone(150, 42, t, .13, 'sine', .75, musicBus);
      if (s % 8 === 4) hiss(t, .13, 1900, .4, musicBus);
      if (s % 2 === 0) hiss(t, .04, 8000, s % 4 === 2 ? .2 : .1, musicBus, 'highpass');
      stepAt += u; stepN++;
    }
  }
  window.Sound = Sound;
})();

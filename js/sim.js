// Movement and rules, stepped at a fixed 60 Hz. No drawing, no DOM: also runs in Node for the tests.
// Speeds are pixels per frame, using the Mega Drive games' values (see README for sources).
(function (root) {
  const { Level } = typeof module === 'object' ? require('./level.js') : root;
  const H = 18;                 // body centre above the ground
  const DEG = Math.PI / 180;
  const P = {
    accel: .046875, brake: .5, friction: .046875, top: 6, max: 16,
    slope: .125, rollUp: .078125, rollDown: .3125, rollFriction: .0234375, rollBrake: .125,
    startRoll: .53125, stopRoll: .5,
    gravity: .21875, jump: 6.5, jumpCut: -4, air: .09375,
    slip: 2.5, lock: 30, dash: 8, skid: 4.5,
    shoes: 60 * 12, safe: 120,
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  class Sim {
    constructor(level) {
      this.L = level;
      const copy = list => list.map(o => ({ ...o }));
      this.rings = copy(level.rings); this.gems = copy(level.gems); this.foes = copy(level.foes); this.boxes = copy(level.boxes);
      this.springs = level.springs.map(s => ({ ...s, t: 0 }));
      this.crumbling = new Map();       // path -> frames since first stepped on
      this.loose = [];
      this.events = [];
      this.frame = 0; this.time = 0; this.count = 0; this.gemCount = 0; this.popped = 0; this.topSpeed = 0;
      this.done = false;
      const q = Level.mainAt(level, 0);
      this.p = {
        x: 0, y: q.y - H, px: 0, py: q.y - H, vx: 0, vy: 0, g: 0, a: 0, pa: 0,
        path: q.p, s: q.s, grounded: true, ball: false, jumping: false, kind: 0, face: 1,
        coyote: 0, buffer: 0, charge: 0, hurt: 0, safe: 0, skid: false, sprung: 0, lock: 0, shoes: 0, shield: false, loopPull: P.slope,
      };
    }
    emit(type, x = this.p.x, y = this.p.y) { this.events.push({ type, x, y }); }
    speed() { const p = this.p; return p.grounded ? Math.abs(p.g) : Math.hypot(p.vx, p.vy); }

    // input: {left, right, down, jump}
    step(input) {
      const p = this.p, L = this.L;
      this.frame++;
      p.px = p.x; p.py = p.y; p.pa = p.a;
      if (this.done) input = { right: p.grounded && p.x < L.goal.x + 330 };
      else if (p.x > 40 || this.time) this.time++;
      this.tapped = input.jump && !this.held;
      if (this.tapped) p.buffer = 6; else if (p.buffer) p.buffer--;
      this.held = !!input.jump;
      if (p.safe) p.safe--;
      if (p.sprung) p.sprung--;
      if (p.shoes && !--p.shoes) this.emit('shoesOff');
      if (p.grounded) this.ground(input); else this.fly(input);
      if (p.x < -380) { p.x = -380; p.vx = Math.max(0, p.vx); if (p.grounded) { p.g = Math.max(0, p.g); p.s = Math.max(p.s, -380 - p.path.X[0]); } }
      for (const [path, t] of this.crumbling) {
        this.crumbling.set(path, t + 1);
        if (t === 34) { this.emit('crumble'); if (p.grounded && p.path === path) this.leave(); }
      }
      this.touch();
      if (!this.done) this.topSpeed = Math.max(this.topSpeed, this.speed());
      if (!this.done && p.x > L.goal.x) { this.done = true; this.doneAt = this.frame; p.ball = false; this.emit('goal', L.goal.x, L.goal.y); }
    }

    ground(input) {
      const p = this.p, sin = Math.sin(p.a), inTube = p.kind === Level.TUBE, fast = p.shoes ? 2 : 1;
      let dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (p.lock) { p.lock--; dir = 0; }
      p.skid = false;

      // Down: roll if moving, crouch if not. Crouched, each tap of jump winds up a launch; letting go of down releases it.
      p.duck = false;
      if (input.down && !inTube) {
        if (p.charge) {
          p.charge = Math.max(1, p.charge - (p.charge - 1) / 32);
          if (this.tapped) { p.charge = Math.min(9, p.charge + 2); this.emit('rev'); }
        } else if (Math.abs(p.g) >= P.startRoll) { if (!p.ball) { p.ball = true; this.emit('roll'); } }
        else if (!p.ball) {
          p.g = 0; p.duck = true; if (dir) p.face = dir; dir = 0;
          if (this.tapped) { p.charge = 1; p.ball = true; p.duck = false; this.emit('rev'); }
        }
        if (p.charge || p.duck) p.buffer = 0;
      } else if (p.charge) {
        p.g = p.face * (P.dash + Math.floor(p.charge - 1) / 2); p.charge = 0; p.buffer = 0; this.emit('launch');
      }

      if (!p.charge) {
        if (inTube) { p.ball = true; if (Math.abs(p.g) < 4) p.g += .3; }
        // Slopes are the engine: standing still is the only time they don't pull.
        let pull = p.ball ? (sin * p.g >= 0 ? P.rollDown : P.rollUp) : P.slope;
        if (p.kind === Level.LOOP) pull = Math.min(pull, p.loopPull);
        if (p.g || Math.abs(p.a) > 45 * DEG) p.g += pull * sin;

        if (p.ball) {
          p.g -= Math.sign(p.g) * Math.min(Math.abs(p.g), P.rollFriction);
          if (dir && dir * p.g < 0) p.g += dir * P.rollBrake;
          if (!inTube && Math.abs(p.g) < P.stopRoll) p.ball = false;
        } else if (dir) {
          if (dir * p.g < 0) {
            if (Math.abs(p.g) >= P.skid || this.skidding) { p.skid = this.skidding = true; if (this.frame % 8 === 0) this.emit('skid'); }
            p.g += dir * P.brake;
            if (dir * p.g >= 0) { p.g = dir * P.brake; p.face = dir; }
          } else {
            p.face = dir;
            // Running only pushes you up to top speed, but never holds you back above it.
            const top = P.top * fast; if (Math.abs(p.g) < top) p.g = clamp(p.g + dir * P.accel * fast, -top, top);
          }
        } else p.g -= Math.sign(p.g) * Math.min(Math.abs(p.g), this.done ? .16 : P.friction * fast);
        if (!p.skid) this.skidding = false;
        p.g = clamp(p.g, -P.max, P.max);
      }

      if (p.buffer && !inTube && !p.charge) {
        p.buffer = 0; this.leave();
        // Jumps push straight off the surface, so slopes throw you.
        p.vx += Math.sin(p.a) * P.jump; p.vy -= Math.cos(p.a) * P.jump;
        p.x += p.vx; p.y += p.vy;
        p.jumping = p.ball = true; this.emit('jump');
        return;
      }

      p.s += p.g;
      const path = p.path;
      if (p.s < 0 && path.type === 'main') { p.s = 0; p.g = Math.max(0, p.g); }
      if (p.s < 0 || p.s > path.len) {
        const end = path.at(clamp(p.s, 0, path.len));
        p.a = end.a; this.place(end); this.leave(); p.coyote = 6;
        if (path.type === 'main' && p.g > 7 && p.a < -.3) this.emit('takeoff');
        return;
      }
      const q = path.at(p.s);
      if (q.k === Level.TUBE && p.kind !== Level.TUBE) this.emit('tube');
      if (q.k === Level.LOOP && p.kind !== Level.LOOP) {
        // Arrive with speed and the loop behaves exactly as it should. Arrive slowly and it pulls less, so nobody gets stuck.
        const l = this.L.loops.find(o => o.path === path && p.s >= path.S[o.from - 1] - 20 && p.s <= path.S[o.to] + 20), r = l ? l.r : 70;
        p.loopPull = clamp((p.g * p.g + 2 * P.accel * Math.PI * r - 11) / (4 * r), .012, 1);
      }
      p.kind = q.k; p.a = q.a; this.place(q);
      const tilt = Math.abs(Math.atan2(Math.sin(p.a), Math.cos(p.a)));
      if (!inTube && Math.abs(p.g) < P.slip && tilt > 45 * DEG) {
        if (tilt >= 90 * DEG) { this.leave(); p.g = 0; p.lock = P.lock; } else if (!p.lock && p.kind !== Level.LOOP) p.lock = P.lock;
      }
    }
    place(q) { this.p.x = q.x + Math.sin(q.a) * H; this.p.y = q.y - Math.cos(q.a) * H; }
    leave() {
      const p = this.p;
      p.vx = Math.cos(p.a) * p.g; p.vy = Math.sin(p.a) * p.g;
      p.grounded = false; p.kind = 0; p.jumping = false; p.skid = false;
    }

    fly(input) {
      const p = this.p, dir = (input.right ? 1 : 0) - (input.left ? 1 : 0), fast = p.shoes ? 2 : 1;
      if (p.coyote && p.buffer) { p.coyote = p.buffer = 0; p.vy = Math.min(p.vy, 0) - P.jump; p.jumping = p.ball = true; this.emit('jump'); }
      if (p.coyote) p.coyote--;
      if (p.jumping && !input.jump && p.vy < P.jumpCut) p.vy = P.jumpCut;
      if (p.hurt) p.hurt--;
      else {
        if (dir) { p.face = dir; if (dir * p.vx < P.top * fast) p.vx += dir * P.air * fast; }
        if (p.vy < 0 && p.vy > -4 && Math.abs(p.vx) >= .125) p.vx -= p.vx / 32;      // air drag near the top of a jump
      }
      p.vy = Math.min(p.vy + P.gravity, 16);
      p.x += p.vx; p.y += p.vy;
      const da = -(p.a - Math.round(p.a / (Math.PI * 2)) * Math.PI * 2);
      p.a += clamp(da, -.049, .049);

      const feet = p.y + H, before = p.py + H;
      let hit = null;
      for (const q of Level.surfacesAt(this.L, p.x)) {
        if (feet < q.y) continue;
        const into = p.vx * -Math.sin(q.a) + p.vy * Math.cos(q.a);   // > 0: moving into the ground
        if (q.p.type === 'main') {
          const wall = this.L.cliffs.find(c => p.x < c && p.px >= c - 1);
          if (wall !== undefined && feet - q.y > 40) { p.x = wall + 1; p.vx = 0; continue; }   // hit a cliff from the low side
          if (into < 0 && feet - q.y > 6) { p.y = q.y - H; continue; }                         // skimming a rising slope
          if (into >= 0 && (!hit || q.y < hit.y)) hit = q;
        } else if (p.vy > 0 && !(this.crumbling.get(q.p) > 34) && before <= q.y + 4 + Math.abs(p.vx * Math.tan(q.a)) && (!hit || q.y < hit.y)) hit = q;
      }
      if (hit) this.land(hit, input);
    }

    // Falling onto a slope turns some or all of the drop into running speed.
    land(q, input) {
      const p = this.p, fall = p.vy, tilt = Math.abs(q.a) / DEG, flatter = Math.abs(p.vx) > Math.abs(p.vy);
      p.g = tilt < 22.5 || flatter ? p.vx : p.vy * (tilt < 45 ? .5 : 1) * Math.sign(q.a);
      p.g = clamp(p.g, -P.max, P.max);
      p.path = q.p; p.s = q.s; p.a = q.a; p.grounded = true; p.kind = 0; p.jumping = false; p.coyote = p.hurt = 0;
      p.ball = !!input.down && Math.abs(p.g) >= P.startRoll;
      if (q.p.crumble && !this.crumbling.has(q.p)) this.crumbling.set(q.p, 0);
      this.combo = 0;
      this.place(q);
      this.emit(fall > 7 ? 'slam' : 'land');
    }

    // Hitting something from above sends you back up as fast as you came down; hold jump to keep the height.
    bounce(y) {
      const p = this.p;
      if (p.grounded) return;
      if (p.vy > 0 && p.y < y) { p.vy = -p.vy; if (!p.jumping) p.jumping = true; } else p.vy -= Math.sign(p.vy);
    }

    touch() {
      const p = this.p, L = this.L, near = (o, r) => Math.abs(o.x - p.x) < r && Math.abs(o.y - p.y) < r;
      for (const r of this.rings) if (!r.got && near(r, 26)) { r.got = this.frame; this.count++; this.emit('ring', r.x, r.y); }
      for (const g of this.gems) if (!g.got && near(g, 34)) { g.got = this.frame; this.gemCount++; this.emit('gem', g.x, g.y); }
      for (const s of this.springs) {
        if (s.t) s.t--;
        if (!s.t && Math.abs(s.x - p.x) < 16 + Math.abs(p.grounded ? p.g : p.vx) / 2 && Math.abs(s.y - H - p.y) < 20) {
          if (p.grounded) this.leave();
          p.vy = -s.power; p.ball = p.jumping = false; p.charge = 0; p.sprung = 45; s.t = 24;
          this.emit('spring', s.x, s.y);
        }
      }
      for (const b of this.boxes) {
        if (b.got || !p.ball || p.charge || Math.abs(b.x - p.x) > 28 || Math.abs(b.y - 16 - p.y) > 32) continue;
        b.got = this.frame; this.bounce(b.y - 16); this.emit('box', b.x, b.y - 16);
        if (b.type === 'rings') { this.count += 10; this.emit('ring', b.x, b.y - 30); }
        else if (b.type === 'shoes') { p.shoes = P.shoes; this.emit('shoes'); }
        else { p.shield = true; this.emit('shield'); }
      }
      for (const f of this.foes) {
        if (f.dead) continue;
        if (f.type === 'crawler') {
          if (Math.abs(f.x - p.x) > 1400) continue;
          f.x += f.dir * .8; if (Math.abs(f.x - f.home) > f.range) f.dir = Math.sign(f.home - f.x);
          const q = Level.mainAt(L, f.x); if (q) { f.y = q.y - 12; f.a = q.a; }
        } else if (f.type === 'fish') {
          f.t += .035; const was = f.y; f.y = f.homeY - Math.max(0, Math.sin(f.t)) * 165; f.up = f.y < was;
        } else { f.t += .035; f.x = f.home + Math.cos(f.t) * 16; f.y = f.homeY + Math.sin(f.t * 2) * 8; }
        if (this.done || !near(f, 25)) continue;
        // Curled up you win, on your feet you don't, however fast you're going.
        if (p.ball) {
          f.dead = this.frame; this.popped++; this.combo = (this.combo || 0) + 1; this.emit('pop', f.x, f.y);
          this.bounce(f.y);
        } else if (!p.safe) this.hurt(f);
      }
      for (const r of this.loose) {
        r.life--; r.vy += .09375; r.x += r.vx; r.y += r.vy;
        const q = r.vy > 0 && Level.mainAt(L, r.x);
        if (q && r.y > q.y - 8) { r.y = q.y - 8; r.vy *= -.75; }
        if (r.life < 192 && near(r, 26)) { r.life = 0; this.count++; this.emit('ring', r.x, r.y); }
      }
      if (this.loose.length) this.loose = this.loose.filter(r => r.life > 0);
    }

    hurt(f) {
      const p = this.p, n = p.shield ? 0 : Math.min(32, this.count);
      if (p.grounded) this.leave();
      p.vx = p.x < f.x ? -2 : 2; p.vy = -4; p.ball = p.jumping = false; p.charge = 0; p.hurt = 40; p.safe = P.safe + 40;
      if (p.shield) { p.shield = false; this.emit('bonk'); return; }
      // Two rings of sixteen, the outer one twice as fast.
      let a = 101.25 * DEG;
      for (let i = 0; i < n; i++) {
        if (i === 16) a = 101.25 * DEG;
        const v = i < 16 ? 4 : 2, side = i % 2 ? -1 : 1;
        this.loose.push({ x: p.x, y: p.y, vx: Math.cos(a) * v * side, vy: -Math.sin(a) * v, life: 256 });
        if (i % 2) a += 22.5 * DEG;
      }
      this.count = 0; this.emit(n ? 'hurt' : 'bonk');
    }
  }

  // Simple autopilot, used behind the title screen and in the tests: runs, rolls down hills, jumps at trouble.
  function autopilot(sim) {
    const p = sim.p, v = sim.speed(), reach = 40 + v * 7;
    const foe = !p.ball && sim.foes.some(f => !f.dead && f.y !== undefined && f.x > p.x && f.x - p.x < reach && Math.abs(f.y - p.y) < 60);
    const roll = p.grounded && p.a > .12 && p.g > 4;
    return { right: true, down: roll, jump: p.grounded ? !sim.held && (foe || (p.ball && !p.kind && Math.abs(p.a) < .2 && p.g < 5)) : p.jumping };
  }

  root.Sim = Sim; root.autopilot = autopilot; root.PHYS = P;
})(typeof module === 'object' ? module.exports : window);

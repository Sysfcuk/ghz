// Movement and rules, stepped at a fixed 60 Hz. No drawing, no DOM: also runs in Node for the tests.
(function (root) {
  const { Level } = typeof module === 'object' ? require('./level.js') : root;
  const H = 18;                 // body centre above the ground
  const P = {
    accel: .1, brake: .5, friction: .05, top: 8, max: 19,
    slopeUp: .062, slopeDown: .135, rollUp: .075, rollDown: .26, rollFriction: .02,
    gravity: .22, jump: 6.7, jumpCut: -3.4, air: .16,
    pad: 13.5, spring: 11.4, blaze: 9,
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  class Sim {
    constructor(level) {
      this.L = level;
      this.rings = level.rings.map(r => ({ ...r }));
      this.gems = level.gems.map(g => ({ ...g }));
      this.foes = level.foes.map(f => ({ ...f }));
      this.springs = level.springs.map(s => ({ ...s, t: 0 }));
      this.pads = level.pads.map(s => ({ ...s, t: 0 }));
      this.loose = [];
      this.events = [];
      this.frame = 0; this.time = 0; this.count = 0; this.gemCount = 0; this.popped = 0; this.topSpeed = 0;
      this.done = false;
      const q = Level.mainAt(level, 0);
      this.p = {
        x: 0, y: q.y - H, px: 0, py: q.y - H, vx: 0, vy: 0, g: 0, a: 0, pa: 0,
        path: q.p, s: q.s, grounded: true, ball: false, jumping: false, kind: 0,
        face: 1, coyote: 0, buffer: 0, charge: 0, hurt: 0, safe: 0, skid: false, sprung: 0,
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
      if (input.jump && !this.held) p.buffer = 7; else if (p.buffer) p.buffer--;
      this.held = !!input.jump;
      if (p.safe) p.safe--;
      if (p.sprung) p.sprung--;
      if (p.grounded) this.ground(input); else this.fly(input);
      if (p.x < -380) { p.x = -380; p.vx = Math.max(0, p.vx); if (p.grounded) { p.g = Math.max(0, p.g); p.s = Math.max(p.s, -380 - p.path.X[0]); } }
      this.touch();
      if (!this.done) this.topSpeed = Math.max(this.topSpeed, this.speed());
      if (!this.done && p.x > L.goal.x) { this.done = true; this.doneAt = this.frame; p.ball = false; this.emit('goal', L.goal.x, L.goal.y); }
    }

    ground(input) {
      const p = this.p, dir = (input.right ? 1 : 0) - (input.left ? 1 : 0), was = p.g;
      const sin = Math.sin(p.a), inTube = p.kind === Level.TUBE;
      p.skid = false;

      // Hold down: roll if moving, otherwise wind up and let go to launch.
      if (input.down && !inTube) {
        if (Math.abs(p.g) > .9 && !p.charge) { if (!p.ball) { p.ball = true; this.emit('roll'); } }
        else if (!p.ball || Math.abs(p.g) < .9) {
          if (!p.charge) this.emit('rev');
          p.charge = Math.min(60, p.charge + 1); p.ball = true; p.g = 0;
          if (dir) p.face = dir;
          if (p.charge % 12 === 0 && p.charge < 60) this.emit('rev');
        }
      } else if (p.charge) {
        p.g = p.face * (8.5 + 5.5 * p.charge / 60); p.charge = 0; this.emit('launch');
      }

      if (!p.charge) {
        const down = sin * p.g >= 0;
        let slope = p.ball ? (down ? P.rollDown : P.rollUp) : (down ? P.slopeDown : P.slopeUp);
        if (p.kind === Level.LOOP) slope = .05;        // loops are meant to be cleared
        if (inTube) { p.ball = true; slope = .1; if (p.g < 10) p.g += .6; }
        p.g += slope * sin;
        if (p.ball) {
          p.g -= Math.sign(p.g) * Math.min(Math.abs(p.g), P.rollFriction);
          if (dir && dir * p.g < 0) p.g += dir * .14;
          if (!input.down && !inTube && Math.abs(p.g) < (dir ? 5 : .6)) p.ball = false;
        } else if (dir) {
          p.face = dir;
          if (dir * p.g < 0) {
            p.g += dir * P.brake;
            if (Math.abs(p.g) > 2.5) { p.skid = true; if (dir * was < -4 && this.frame % 8 === 0) this.emit('skid'); }
          } else if (Math.abs(p.g) < P.top) p.g = clamp(p.g + dir * P.accel * (this.done ? .5 : 1), -P.top, P.top);
          else p.g -= Math.sign(p.g) * .008;            // over top speed only bleeds slowly
        } else p.g -= Math.sign(p.g) * Math.min(Math.abs(p.g), this.done ? .16 : P.friction);
        p.g = clamp(p.g, -P.max, P.max);
      }

      if (p.buffer && !inTube && !p.charge) {
        p.buffer = 0; this.leave();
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
        p.a = end.a; this.place(end); this.leave(); p.coyote = 7;
        if (path.type === 'main' && p.g > 9 && p.a < -.3) this.emit('takeoff');
        return;
      }
      const q = path.at(p.s);
      if (q.k === Level.TUBE && p.kind !== Level.TUBE) this.emit('tube');
      if (q.k !== Level.TUBE && p.kind === Level.TUBE && p.g > 0) { p.g = Math.max(p.g, 12); this.emit('launch'); }
      p.kind = q.k; p.a = q.a; this.place(q);
      if (p.kind === Level.LOOP && Math.abs(p.g) < 2.6 && Math.cos(p.a) < .3) { this.leave(); p.ball = true; }
    }
    place(q) { this.p.x = q.x + Math.sin(q.a) * H; this.p.y = q.y - Math.cos(q.a) * H; }
    leave() {
      const p = this.p;
      p.vx = Math.cos(p.a) * p.g; p.vy = Math.sin(p.a) * p.g;
      p.grounded = false; p.kind = 0; p.jumping = false; p.skid = false;
    }

    fly(input) {
      const p = this.p, dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (p.coyote && p.buffer) { p.coyote = p.buffer = 0; p.vy = Math.min(p.vy, 0) - P.jump; p.jumping = p.ball = true; this.emit('jump'); }
      if (p.coyote) p.coyote--;
      if (p.jumping && !input.jump && p.vy < P.jumpCut) p.vy = P.jumpCut;
      if (p.hurt) p.hurt--;
      else if (dir) { p.face = dir; if (dir * p.vx < P.top) p.vx += dir * P.air; }
      p.vy = Math.min(p.vy + P.gravity, 15);
      p.x += p.vx; p.y += p.vy;
      let da = -(p.a - Math.round(p.a / (Math.PI * 2)) * Math.PI * 2);
      p.a += clamp(da, -.06, .06);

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
        } else if (p.vy > 0 && before <= q.y + 4 + Math.abs(p.vx * Math.tan(q.a)) && (!hit || q.y < hit.y)) hit = q;
      }
      if (hit) {
        const fall = p.vy;
        p.g = clamp(p.vx * Math.cos(hit.a) + p.vy * Math.sin(hit.a), -P.max, P.max);
        p.path = hit.p; p.s = hit.s; p.a = hit.a; p.grounded = true; p.kind = 0; p.jumping = false; p.coyote = p.hurt = 0;
        p.ball = !!input.down && Math.abs(p.g) > .9;
        this.combo = 0;
        this.place(hit);
        this.emit(fall > 7 ? 'slam' : 'land');
      }
    }

    touch() {
      const p = this.p, L = this.L, near = (o, r) => Math.abs(o.x - p.x) < r && Math.abs(o.y - p.y) < r;
      for (const r of this.rings) if (!r.got && near(r, 30)) { r.got = this.frame; this.count++; this.emit('ring', r.x, r.y); }
      for (const g of this.gems) if (!g.got && near(g, 36)) { g.got = this.frame; this.gemCount++; this.emit('gem', g.x, g.y); }
      for (const s of this.springs) {
        if (s.t) s.t--;
        if (!s.t && Math.abs(s.x - p.x) < 18 + Math.abs(p.vx) / 2 * !p.grounded + Math.abs(p.g) / 2 * p.grounded && Math.abs(s.y - H - p.y) < 20) {
          if (p.grounded) this.leave();
          p.vy = -P.spring; p.vx = clamp(p.vx, -9, 9); p.ball = false; p.charge = 0; p.sprung = 45; s.t = 24;
          this.emit('spring', s.x, s.y);
        }
      }
      for (const s of this.pads) {
        if (s.t) s.t--;
        if (!s.t && p.grounded && p.g > -1 && Math.abs(s.x - p.x) < 14 + Math.abs(p.g) / 2 && Math.abs(s.y - H - p.y) < 22) {
          p.g = Math.max(p.g, P.pad); p.face = 1; p.charge = 0; s.t = 30; this.emit('pad', s.x, s.y);
        }
      }
      for (const f of this.foes) {
        if (f.dead) continue;
        if (f.type === 'crawler') {
          if (Math.abs(f.x - p.x) > 1400) continue;
          f.x += f.dir * .5; if (Math.abs(f.x - f.home) > f.range) f.dir = Math.sign(f.home - f.x);
          const q = Level.mainAt(L, f.x); if (q) { f.y = q.y - 12; f.a = q.a; }
        } else { f.t += .035; f.x = f.home + Math.cos(f.t) * 16; f.y = f.homeY + Math.sin(f.t * 2) * 8; }
        if (this.done || !near(f, 27)) continue;
        // Balled up or at full tilt, you go straight through.
        if (p.ball || p.sprung || this.speed() >= P.blaze) {
          f.dead = this.frame; this.popped++; this.combo = (this.combo || 0) + 1; this.emit('pop', f.x, f.y);
          if (!p.grounded && p.vy > 0) { p.vy = this.held ? -Math.max(p.vy, 6.2) : -4.5; p.jumping = false; }
        } else if (!p.safe) this.hurt(f);
      }
      for (const r of this.loose) {
        r.life--; r.vy += .18; r.x += r.vx; r.y += r.vy;
        const q = Level.mainAt(L, r.x);
        if (q && r.y > q.y - 8 && r.vy > 0) { r.y = q.y - 8; r.vy *= -.7; }
        if (r.life < 220 && near(r, 26)) { r.life = 0; this.count++; this.emit('ring', r.x, r.y); }
      }
      if (this.loose.length) this.loose = this.loose.filter(r => r.life > 0);
    }

    hurt(f) {
      const p = this.p, n = Math.min(16, this.count);
      if (p.grounded) this.leave();
      p.vx = p.x < f.x ? -2.6 : 2.6; p.vy = -4; p.ball = p.jumping = false; p.charge = 0; p.hurt = 28; p.safe = 130;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (i + .5) / n;
        this.loose.push({ x: p.x, y: p.y, vx: Math.cos(a) * 3.2 + 1, vy: -Math.sin(a) * 5, life: 260 });
      }
      this.count = 0; this.emit(n ? 'hurt' : 'bonk');
    }
  }

  // Simple autopilot, used behind the title screen and in the tests.
  function autopilot(sim) {
    const p = sim.p, slow = sim.speed() < 9;
    const foe = slow && sim.foes.some(f => !f.dead && f.type === 'crawler' && f.x - p.x > 0 && f.x - p.x < 62 && Math.abs(f.y - p.y) < 50);
    return { right: true, jump: foe || (!p.grounded && p.jumping && p.vy < 0) };
  }

  root.Sim = Sim; root.autopilot = autopilot; root.PHYS = P;
})(typeof module === 'object' ? module.exports : window);

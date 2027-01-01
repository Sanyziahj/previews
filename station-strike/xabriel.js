/* Stage 7: Xabriel: Meteor Storm. Preview-only add-on for Station Strike. */
(function () {
  "use strict";

  var W = 384, H = 216;
  var END_X = 2920;
  var BOSS_CAM = END_X - 300;
  var held = { up: false, down: false, left: false, right: false, jump: false, shoot: false, board: false, med: false };
  var jumpEdge = false, shootEdge = false, boardEdge = false, medEdge = false;
  var S7 = null;
  var stars = null;

  function api() { return window.__SSAPI; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function bindHeld() {
    var map = {
      ArrowUp: "up", KeyW: "up",
      ArrowDown: "down", KeyS: "down",
      ArrowLeft: "left", KeyA: "left",
      ArrowRight: "right", KeyD: "right",
      KeyZ: "jump", Space: "jump",
      KeyX: "shoot", KeyJ: "shoot", ControlLeft: "shoot",
      KeyC: "board", KeyK: "board",
      KeyV: "med", KeyL: "med"
    };
    window.addEventListener("keydown", function (e) {
      var k = map[e.code];
      if (!k) return;
      if (!held[k]) {
        if (k === "jump") jumpEdge = true;
        if (k === "shoot") shootEdge = true;
        if (k === "board") boardEdge = true;
        if (k === "med") medEdge = true;
      }
      held[k] = true;
    });
    window.addEventListener("keyup", function (e) {
      var k = map[e.code];
      if (k) held[k] = false;
    });
    window.addEventListener("blur", function () {
      Object.keys(held).forEach(function (k) { held[k] = false; });
    });
    document.querySelectorAll("[data-b]").forEach(function (el) {
      var k = el.dataset.b;
      var key = k === "up" ? "up" : k === "down" ? "down" : k;
      if (!(key in held)) return;
      var on = function (e) {
        if (e && e.cancelable) e.preventDefault();
        if (!held[key]) {
          if (key === "jump") jumpEdge = true;
          if (key === "shoot") shootEdge = true;
          if (key === "board") boardEdge = true;
          if (key === "med") medEdge = true;
        }
        held[key] = true;
      };
      var off = function () { held[key] = false; };
      el.addEventListener("pointerdown", on);
      el.addEventListener("pointerup", off);
      el.addEventListener("pointerleave", off);
      el.addEventListener("pointercancel", off);
    });
  }

  function analog() {
    var ax = 0, ay = 0;
    var pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (var i = 0; i < pads.length; i++) {
      var gp = pads[i];
      if (!gp || !gp.connected) continue;
      var x = gp.axes && gp.axes[0] || 0;
      var y = gp.axes && gp.axes[1] || 0;
      if (Math.abs(x) > 0.18) ax = x;
      if (Math.abs(y) > 0.18) ay = y;
      if (gp.buttons) {
        if (gp.buttons[14] && gp.buttons[14].pressed) ax = -1;
        if (gp.buttons[15] && gp.buttons[15].pressed) ax = 1;
        if (gp.buttons[12] && gp.buttons[12].pressed) ay = -1;
        if (gp.buttons[13] && gp.buttons[13].pressed) ay = 1;
      }
      break;
    }
    if (!ax) ax = (held.right ? 1 : 0) - (held.left ? 1 : 0);
    if (!ay) ay = (held.down ? 1 : 0) - (held.up ? 1 : 0);
    var m = Math.hypot(ax, ay);
    if (m > 1) { ax /= m; ay /= m; }
    return { x: ax, y: ay };
  }

  /* Hand-built maze: gap center and height at each wall. Open stretches sit between groups. */
  var WALLS = [
    { x: 420, gap: 108, h: 70 },
    { x: 560, gap: 92, h: 66 },
    { x: 700, gap: 118, h: 64 },
    { x: 1040, gap: 78, h: 62 },
    { x: 1180, gap: 128, h: 60 },
    { x: 1320, gap: 96, h: 58 },
    { x: 1680, gap: 120, h: 58 },
    { x: 1820, gap: 74, h: 56 },
    { x: 1960, gap: 112, h: 56 },
    { x: 2300, gap: 88, h: 54 },
    { x: 2440, gap: 124, h: 54 },
    { x: 2580, gap: 100, h: 52 }
  ];

  function gapY(x) {
    if (x < WALLS[0].x) return 108;
    for (var i = 0; i < WALLS.length - 1; i++) {
      if (x < WALLS[i + 1].x) {
        var a = WALLS[i], b = WALLS[i + 1];
        var t = (x - a.x) / (b.x - a.x);
        return lerp(a.gap, b.gap, t);
      }
    }
    return WALLS[WALLS.length - 1].gap;
  }

  function makeRock(x, y, r, hp, vx, vy, kind) {
    return {
      x: x, y: y, r: r, hp: hp, max: hp,
      vx: vx || 0, vy: vy || 0,
      kind: kind || "rock",
      flash: 0, spin: (x + y) % 6, dead: false
    };
  }

  function addWall(list, wall) {
    var top = wall.gap - wall.h / 2;
    var bot = wall.gap + wall.h / 2;
    var y;
    for (y = 22; y < top - 6; y += 26) list.push(makeRock(wall.x, y, 11, 3, 0, 0, "rock"));
    for (y = bot + 12; y < 198; y += 26) list.push(makeRock(wall.x + 6, y, 11, 3, 0, 0, "rock"));
  }

  function buildWorld() {
    var meteors = [];
    WALLS.forEach(function (wall) { addWall(meteors, wall); });
    var comets = [
      makeRock(760, 64, 9, 2, -26, 10, "comet"),
      makeRock(1260, 146, 9, 2, -30, -8, "comet"),
      makeRock(1740, 58, 10, 2, -28, 12, "comet"),
      makeRock(2140, 150, 9, 2, -32, -10, "comet"),
      makeRock(2500, 70, 10, 2, -30, 8, "comet")
    ];
    var saucers = [
      { x: 880, y: 64, kind: "laser", hp: 5 },
      { x: 1500, y: 150, kind: "tractor", hp: 6 },
      { x: 2080, y: 62, kind: "laser", hp: 6 },
      { x: 2700, y: 148, kind: "tractor", hp: 7 }
    ].map(function (s) {
      return { x: s.x, y: s.y, baseY: s.y, kind: s.kind, hp: s.hp, max: s.hp, cd: 1.6, beam: 0, flash: 0, dead: false, t: 0 };
    });
    var plats = [
      { x: 820, y: 172, w: 54 },
      { x: 1460, y: 168, w: 52 },
      { x: 2040, y: 174, w: 54 },
      { x: 2520, y: 166, w: 50 },
      { x: 600, y: 178, w: 44 },
      { x: 1240, y: 176, w: 44 },
      { x: 1880, y: 178, w: 44 }
    ];
    var picks = [
      { x: 360, y: 108, kind: "tri" },
      { x: 840, y: 150, kind: "board" },
      { x: 1100, y: 100, kind: "med" },
      { x: 1480, y: 146, kind: "board" },
      { x: 1760, y: 96, kind: "tri" },
      { x: 2060, y: 152, kind: "board" },
      { x: 2400, y: 110, kind: "med" },
      { x: 2540, y: 144, kind: "board" }
    ];
    return { meteors: meteors.concat(comets), saucers: saucers, plats: plats, picks: picks };
  }

  function ensureStars() {
    if (stars) return;
    stars = [];
    for (var i = 0; i < 70; i++) {
      stars.push({
        x: (i * 97) % 420,
        y: (i * 53) % 200 + 6,
        l: i % 3,
        c: i % 7 === 0 ? "#ffffff" : i % 3 === 0 ? "#c9d1e3" : "#6d7690"
      });
    }
  }

  function resetRun() {
    var A = api();
    var G = A.G, P = A.pl;
    var world = buildWorld();
    ensureStars();
    S7 = {
      cam: 0, px: 78, py: 108, vx: 0, vy: 0, face: 1,
      onBoard: true, onPlat: false, boards: 3,
      inv: 1.2, shootCd: 0, tri: 2,
      shots: [], eShots: [], parts: [], trail: [],
      meteors: world.meteors, saucers: world.saucers, plats: world.plats, picks: world.picks,
      tractor: null, struggle: 0, check: 0, clearT: 0,
      msg: "METEOR STORM", msgT: 2.2, scroll: 42, hurt: 0,
      phase: "maze", boss: null, rescueT: 0, line: 0, flash: 0
    };
    G.level = 7;
    G.paused = false;
    P.hp = 10;
    P.dead = false;
    P.boards = 3;
    P.x = S7.px;
    P.y = S7.py;
    A.setCam(0);
    A.music("sky");
  }

  function begin() {
    var A = api();
    if (!A) return;
    A.G.level = 7;
    A.G.part = 0;
    resetRun();
    A.setState("intro");
  }

  function respawn() {
    var A = api();
    var ck = S7.check;
    var boards = Math.max(1, S7.boards);
    resetRun();
    S7.check = ck;
    S7.boards = boards;
    if (ck >= 3) startBoss(true);
    else {
      S7.cam = ck === 0 ? 0 : ck === 1 ? 980 : 1960;
      S7.px = S7.cam + 78;
      S7.py = gapY(S7.px);
      S7.onBoard = true;
    }
    S7.inv = 1.6;
    A.setCam(S7.cam);
    A.setState("play");
    A.G.paused = false;
  }

  function startBoss() {
    var A = api();
    S7.phase = "boss";
    S7.check = 3;
    S7.cam = BOSS_CAM;
    S7.scroll = 0;
    S7.px = S7.cam + 70;
    S7.py = 118;
    S7.vx = 0;
    S7.vy = 0;
    S7.onBoard = true;
    S7.tractor = null;
    S7.eShots = [];
    S7.shots = [];
    S7.saucers.forEach(function (s) { s.dead = true; });
    S7.meteors = [
      makeRock(S7.cam + 156, 42, 11, 99, 8, 6, "rock"),
      makeRock(S7.cam + 250, 178, 10, 99, -7, -6, "rock")
    ];
    S7.boss = {
      x: S7.cam + 206, y: 86, hp: 36, max: 36, flash: 0,
      fade: 1, fadeT: 0, solid: true, mode: "drift", modeT: 1.5,
      aim: 0, tendril: 0, orbX: S7.cam + 236, orbY: 58, orbCd: 1.8, t: 0
    };
    S7.msg = "VISION OF THE VOID";
    S7.msgT = 1.8;
    S7.inv = 1.4;
    A.setCam(S7.cam);
    A.music("ovl");
  }

  function startRescue() {
    var A = api();
    S7.phase = "rescue";
    S7.rescueT = 0;
    S7.line = 0;
    S7.msg = "";
    S7.msgT = 0;
    S7.onBoard = true;
    S7.eShots = [];
    S7.shots = [];
    S7.boss = null;
    A.G.score += 10000;
    A.sfx.board();
    A.music("sky");
  }

  function burst(x, y, cols, n) {
    for (var i = 0; i < n; i++) {
      S7.parts.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * 100,
        vy: (Math.random() - 0.5) * 100,
        life: 0.28 + Math.random() * 0.28,
        c: cols[i % cols.length],
        s: 1 + (i % 2)
      });
    }
    if (S7.parts.length > 90) S7.parts.splice(0, S7.parts.length - 90);
  }

  function knockOff() {
    var A = api();
    S7.onBoard = false;
    S7.onPlat = false;
    S7.vy = 36;
    S7.inv = 1.15;
    S7.flash = 0.12;
    S7.msg = "BOARD LOST";
    S7.msgT = 1.1;
    A.sfx.hit();
    burst(S7.px, S7.py + 12, ["#ff4fd8", "#4ff0ff", "#ffffff"], 12);
  }

  function hurt(dmg) {
    var A = api();
    if (S7.inv > 0 || A.pl.dead || A.G.state !== "play") return;
    if (S7.phase === "maze" && S7.onBoard) {
      knockOff();
      return;
    }
    A.pl.hp -= dmg;
    S7.inv = 1.15;
    S7.hurt = 0.3;
    S7.flash = 0.1;
    A.sfx.hurt();
    A.G.shake = 3;
    if (A.pl.hp <= 0) die();
  }

  function die() {
    var A = api();
    if (A.pl.dead) return;
    A.pl.dead = true;
    A.pl.hp = 0;
    A.G.lives--;
    A.setState("dead");
    A.sfx.die();
    burst(S7.px, S7.py, ["#eef2fa", "#8e98b0", "#ff4fd8"], 14);
  }

  function trySummon() {
    var A = api();
    if (S7.onBoard) return false;
    if (!S7.onPlat) {
      S7.msg = "LAND ON A PLATFORM";
      S7.msgT = 0.9;
      return false;
    }
    if (S7.boards <= 0) {
      S7.msg = "NO BOARD";
      S7.msgT = 0.9;
      return false;
    }
    S7.boards--;
    S7.onBoard = true;
    S7.vy = 0;
    S7.msg = "BOARD ON";
    S7.msgT = 0.8;
    A.sfx.board();
    burst(S7.px, S7.py + 14, ["#ff4fd8", "#4ff0ff", "#ffffff"], 10);
    return true;
  }

  function fireShot(spread) {
    var A = api();
    var angles = spread ? [-0.28, 0, 0.28] : [0];
    for (var i = 0; i < angles.length; i++) {
      S7.shots.push({
        x: S7.px + 16, y: S7.py - 4,
        vx: Math.cos(angles[i]) * 280,
        vy: Math.sin(angles[i]) * 280,
        life: 0.72, tri: !!spread
      });
    }
    if (spread) A.sfx.zap();
    else A.sfx.shoot();
  }

  function hitRock(m, dmg) {
    if (m.kind === "rock" && m.hp >= 90) return;
    m.hp -= dmg;
    m.flash = 0.08;
    if (m.hp <= 0) {
      m.dead = true;
      api().G.score += m.kind === "comet" ? 80 : 40;
      burst(m.x, m.y, m.kind === "comet" ? ["#c9844a", "#ffcc66", "#ffffff"] : ["#c9d1e3", "#8b93a8", "#ffffff"], 8);
      api().sfx.hit();
    }
  }

  function circleHit(ax, ay, ar, bx, by, br) {
    var dx = ax - bx, dy = ay - by, r = ar + br;
    return dx * dx + dy * dy < r * r;
  }

  function steer(dt, speedX, speedY) {
    var input = analog();
    var ax = input.x * speedX;
    var ay = input.y * speedY;
    S7.vx += clamp(ax - S7.vx, -980 * dt, 980 * dt);
    S7.vy += clamp(ay - S7.vy, -980 * dt, 980 * dt);
    if (!input.x) S7.vx *= Math.pow(0.04, dt);
    if (!input.y) S7.vy *= Math.pow(0.04, dt);
    if (input.x) S7.face = input.x > 0 ? 1 : -1;
    return input;
  }

  function landCheck() {
    S7.onPlat = false;
    if (S7.onBoard) return;
    for (var i = 0; i < S7.plats.length; i++) {
      var p = S7.plats[i];
      if (S7.vy >= 0 && S7.px > p.x - 6 && S7.px < p.x + p.w + 6 && S7.py + 20 >= p.y && S7.py + 20 <= p.y + 12) {
        S7.py = p.y - 20;
        S7.vy = 0;
        S7.onPlat = true;
      }
    }
  }

  function updateShots(dt, hitBoss) {
    var A = api();
    var i, sh, m, s;
    for (i = 0; i < S7.shots.length; i++) {
      sh = S7.shots[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt;
      if (!hitBoss) {
        for (var mi = 0; mi < S7.meteors.length; mi++) {
          m = S7.meteors[mi];
          if (m.dead) continue;
          if (circleHit(sh.x, sh.y, 3, m.x, m.y, m.r)) {
            sh.life = 0;
            hitRock(m, sh.tri ? 2 : 1);
            break;
          }
        }
        for (var si = 0; si < S7.saucers.length; si++) {
          s = S7.saucers[si];
          if (s.dead) continue;
          if (circleHit(sh.x, sh.y, 3, s.x, s.y, 12)) {
            sh.life = 0;
            s.hp -= sh.tri ? 2 : 1;
            s.flash = 0.08;
            if (s.hp <= 0) {
              s.dead = true;
              A.G.score += 250;
              burst(s.x, s.y, ["#ff4fd8", "#4ff0ff", "#ffffff"], 12);
              A.sfx.boom();
            }
          }
        }
      }
    }
    S7.shots = S7.shots.filter(function (q) { return q.life > 0 && q.x < S7.cam + 410; });
  }

  function updatePlay(dt) {
    var A = api();
    var G = A.G, P = A.pl;
    var i, m, s, sh, p;
    S7.scroll = 40 + Math.min(14, S7.cam / 220);
    S7.cam += S7.scroll * dt;
    if (S7.cam > END_X - 300) S7.cam = END_X - 300;
    A.setCam(S7.cam);

    if (S7.cam > 980 && S7.check < 1) { S7.check = 1; S7.msg = "CHECKPOINT"; S7.msgT = 1.3; A.sfx.check(); }
    if (S7.cam > 1960 && S7.check < 2) { S7.check = 2; S7.msg = "CHECKPOINT"; S7.msgT = 1.3; A.sfx.check(); }

    var input;
    if (S7.tractor) {
      input = analog();
      S7.struggle += (Math.abs(input.x) + Math.abs(input.y) + (jumpEdge || shootEdge || boardEdge ? 1 : 0)) * dt * 2.4;
      S7.px = lerp(S7.px, S7.tractor.x - 10, dt * 1.5);
      S7.py = lerp(S7.py, S7.tractor.y + 8, dt * 1.5);
      if (S7.struggle > 1) {
        S7.tractor = null;
        S7.struggle = 0;
        S7.inv = 0.6;
        S7.msg = "BROKE FREE";
        S7.msgT = 0.9;
      }
    } else if (S7.onBoard) {
      steer(dt, 200, 180);
      S7.px += (S7.vx + S7.scroll * 0.12) * dt;
      S7.py += S7.vy * dt;
    } else {
      input = analog();
      S7.vy += 240 * dt;
      S7.vx += clamp(input.x * 110 - S7.vx, -480 * dt, 480 * dt);
      S7.px += S7.vx * dt;
      S7.py += S7.vy * dt;
      landCheck();
    }

    S7.px = clamp(S7.px, S7.cam + 20, S7.cam + 300);
    S7.py = clamp(S7.py, 30, 236);
    if (S7.py > 228) die();

    S7.inv = Math.max(0, S7.inv - dt);
    S7.shootCd = Math.max(0, S7.shootCd - dt);
    S7.hurt = Math.max(0, S7.hurt - dt);
    S7.msgT = Math.max(0, S7.msgT - dt);
    S7.flash = Math.max(0, S7.flash - dt);

    if (boardEdge) {
      if (!S7.onBoard) trySummon();
      else if (S7.tri > 0) {
        fireShot(true);
        S7.tri--;
        S7.shootCd = 0.28;
        S7.msg = "TRI-LASER";
        S7.msgT = 0.7;
      }
    }
    if ((held.shoot || A.input.shoot) && S7.shootCd <= 0 && S7.onBoard) {
      fireShot(false);
      S7.shootCd = 0.16;
    }
    if (medEdge && P.meds > 0 && P.hp < 10) {
      P.meds--;
      P.hp = Math.min(10, P.hp + 5);
      S7.msg = "+5 HP";
      S7.msgT = 0.8;
      A.sfx.pick();
    }

    updateShots(dt, false);

    for (i = 0; i < S7.meteors.length; i++) {
      m = S7.meteors[i];
      if (m.dead) continue;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.spin += dt;
      m.flash = Math.max(0, m.flash - dt);
      if (m.kind === "comet") {
        if (m.y < 24 || m.y > 190) m.vy *= -1;
        if (m.x < S7.cam - 40) m.dead = true;
      }
      if (S7.inv <= 0 && circleHit(S7.px, S7.py + 4, 11, m.x, m.y, m.r - 1)) hurt(2);
    }

    for (i = 0; i < S7.saucers.length; i++) {
      s = S7.saucers[i];
      if (s.dead) continue;
      s.t += dt;
      s.y = s.baseY + Math.sin(s.t * 1.4) * 8;
      s.flash = Math.max(0, s.flash - dt);
      s.cd -= dt;
      var near = Math.hypot(S7.px - s.x, S7.py - s.y);
      if (s.kind === "tractor" && near < 50 && S7.onBoard && S7.inv <= 0) {
        s.beam = 1;
        if (near < 38) {
          S7.tractor = s;
          S7.struggle = 0;
          S7.msg = "TRACTOR! MASH";
          S7.msgT = 1.2;
        }
      } else s.beam = Math.max(0, s.beam - dt);
      if (s.kind === "laser" && s.cd <= 0 && s.x < S7.cam + 330 && s.x > S7.cam + 20) {
        s.cd = 1.7;
        var ang = Math.atan2(S7.py - s.y, S7.px - s.x);
        S7.eShots.push({ x: s.x - 8, y: s.y + 4, vx: Math.cos(ang) * 100, vy: Math.sin(ang) * 100, life: 2.4, kind: "laser" });
        A.sfx.laser();
      }
      if (S7.inv <= 0 && near < 16) hurt(2);
    }

    for (i = 0; i < S7.eShots.length; i++) {
      sh = S7.eShots[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt;
      if (S7.inv <= 0 && circleHit(S7.px, S7.py, 9, sh.x, sh.y, 3)) {
        sh.life = 0;
        hurt(1);
      }
    }
    S7.eShots = S7.eShots.filter(function (q) { return q.life > 0; });

    for (i = 0; i < S7.picks.length; i++) {
      p = S7.picks[i];
      if (p.got) continue;
      if (Math.abs(S7.px - p.x) < 16 && Math.abs(S7.py - p.y) < 18) {
        p.got = true;
        if (p.kind === "tri") { S7.tri = Math.min(5, S7.tri + 2); S7.msg = "TRI-LASER +2"; }
        else if (p.kind === "board") { S7.boards = Math.min(5, S7.boards + 1); S7.msg = "+BOARD"; }
        else { P.meds = Math.min(3, (P.meds || 0) + 1); S7.msg = "+MED"; }
        S7.msgT = 0.9;
        G.score += 100;
        A.sfx.pick();
      }
    }

    for (i = 0; i < S7.parts.length; i++) {
      p = S7.parts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    S7.parts = S7.parts.filter(function (q) { return q.life > 0; });

    if (S7.onBoard && Math.floor(G.t * 20) % 2 === 0) {
      S7.trail.unshift({ x: S7.px, y: S7.py });
      if (S7.trail.length > 5) S7.trail.pop();
    }

    P.x = S7.px;
    P.y = S7.py;
    P.boards = S7.boards;

    if (S7.phase === "maze" && (S7.px > END_X - 40 || S7.cam >= END_X - 300)) startBoss();
  }

  function updateBoss(dt) {
    var A = api();
    var G = A.G, P = A.pl;
    var b = S7.boss;
    var i, m, sh;
    S7.onBoard = true;
    S7.cam = BOSS_CAM;
    A.setCam(S7.cam);
    steer(dt, 190, 170);
    S7.px = clamp(S7.px + S7.vx * dt, S7.cam + 22, S7.cam + 210);
    S7.py = clamp(S7.py + S7.vy * dt, 36, 176);

    S7.inv = Math.max(0, S7.inv - dt);
    S7.shootCd = Math.max(0, S7.shootCd - dt);
    S7.hurt = Math.max(0, S7.hurt - dt);
    S7.msgT = Math.max(0, S7.msgT - dt);
    S7.flash = Math.max(0, S7.flash - dt);

    if ((held.shoot || A.input.shoot) && S7.shootCd <= 0) {
      fireShot(false);
      S7.shootCd = 0.16;
    }
    if (boardEdge && S7.tri > 0) {
      fireShot(true);
      S7.tri--;
      S7.shootCd = 0.28;
      S7.msg = "TRI-LASER";
      S7.msgT = 0.7;
    }
    if (medEdge && P.meds > 0 && P.hp < 10) {
      P.meds--;
      P.hp = Math.min(10, P.hp + 5);
      S7.msg = "+5 HP";
      S7.msgT = 0.8;
      A.sfx.pick();
    }

    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    b.fadeT += dt;
    if (b.fadeT > 4.4) {
      b.fadeT = 0;
      b.solid = false;
      S7.msg = "VOV FADES";
      S7.msgT = 0.8;
    }
    if (!b.solid && b.fadeT > 1.4) b.solid = true;
    b.fade = b.solid ? 1 : 0.3;

    b.x = S7.cam + 198 + Math.sin(b.t * 0.7) * 20;
    b.y = 84 + Math.sin(b.t * 1.05) * 20;
    b.orbX = b.x + 30 + Math.sin(b.t * 1.7) * 7;
    b.orbY = b.y - 32 + Math.cos(b.t * 1.4) * 6;

    b.modeT -= dt;
    if (b.mode === "drift" && b.modeT <= 0 && b.solid) {
      var pick = Math.floor(b.t * 3) % 3;
      b.mode = pick === 0 ? "beam" : pick === 1 ? "tendril" : "orb";
      b.modeT = b.mode === "beam" ? 1.6 : 1.45;
      b.aim = Math.atan2(S7.py - b.y, S7.px - b.x);
      S7.msg = b.mode === "beam" ? "EYE BEAM" : b.mode === "tendril" ? "SMOKE SWIPE" : "ORB SHOT";
      S7.msgT = 0.7;
    }
    if (b.mode !== "drift" && b.modeT <= 0) {
      b.mode = "drift";
      b.modeT = 1.2;
      b.tendril = 0;
    }
    if (b.mode === "beam" && b.modeT < 0.72 && b.modeT > 0.64 && b.solid) {
      S7.eShots.push({ x: b.x - 10, y: b.y - 4, vx: Math.cos(b.aim) * 145, vy: Math.sin(b.aim) * 145, life: 1.6, kind: "beam" });
      A.sfx.laser();
    }
    if (b.mode === "tendril") {
      b.tendril = clamp(1 - b.modeT / 1.45, 0, 1);
      if (b.tendril > 0.55 && b.solid && S7.inv <= 0) {
        var tx = b.x - 18 - b.tendril * 86;
        var ty = b.y + 12 + Math.sin(b.t * 6) * 8;
        if (Math.abs(S7.px - tx) < 16 && Math.abs(S7.py - ty) < 18) hurt(2);
      }
    }
    b.orbCd -= dt;
    if (b.mode === "orb" && b.orbCd <= 0 && b.solid) {
      b.orbCd = 1.15;
      var oa = Math.atan2(S7.py - b.orbY, S7.px - b.orbX);
      S7.eShots.push({ x: b.orbX, y: b.orbY, vx: Math.cos(oa) * 92, vy: Math.sin(oa) * 92, life: 2.2, kind: "orb" });
      A.sfx.orb();
    }

    for (i = 0; i < S7.shots.length; i++) {
      sh = S7.shots[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt;
      if (b.solid && circleHit(sh.x, sh.y, 3, b.x, b.y, 18)) {
        sh.life = 0;
        b.hp -= sh.tri ? 2 : 1;
        b.flash = 0.08;
        A.sfx.hit();
        burst(sh.x, sh.y, ["#d8b4ff", "#ffffff", "#ff4fd8"], 5);
      } else if (circleHit(sh.x, sh.y, 3, b.orbX, b.orbY, 8)) {
        sh.life = 0;
        b.orbCd = 1.8;
        burst(b.orbX, b.orbY, ["#ff4fd8", "#ffffff"], 6);
        A.sfx.tink();
      }
    }
    S7.shots = S7.shots.filter(function (q) { return q.life > 0; });

    for (i = 0; i < S7.meteors.length; i++) {
      m = S7.meteors[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < S7.cam + 120 || m.x > S7.cam + 330) m.vx *= -1;
      if (m.y < 28 || m.y > 186) m.vy *= -1;
      if (S7.inv <= 0 && circleHit(S7.px, S7.py, 10, m.x, m.y, m.r - 1)) hurt(1);
    }
    for (i = 0; i < S7.eShots.length; i++) {
      sh = S7.eShots[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt;
      if (S7.inv <= 0 && circleHit(S7.px, S7.py, 9, sh.x, sh.y, sh.kind === "beam" ? 4 : 3)) {
        sh.life = 0;
        hurt(sh.kind === "beam" ? 2 : 1);
      }
    }
    S7.eShots = S7.eShots.filter(function (q) { return q.life > 0; });
    if (b.solid && S7.inv <= 0 && circleHit(S7.px, S7.py, 11, b.x, b.y + 8, 16)) hurt(2);

    for (i = 0; i < S7.parts.length; i++) {
      S7.parts[i].x += S7.parts[i].vx * dt;
      S7.parts[i].y += S7.parts[i].vy * dt;
      S7.parts[i].life -= dt;
    }
    S7.parts = S7.parts.filter(function (q) { return q.life > 0; });
    P.x = S7.px;
    P.y = S7.py;
    if (b.hp <= 0) {
      burst(b.x, b.y, ["#b48cff", "#ff4fd8", "#ffffff", "#6a3a9a"], 20);
      A.sfx.boom();
      startRescue();
    }
  }

  function updateRescue(dt) {
    var A = api();
    S7.rescueT += dt;
    S7.msgT = Math.max(0, S7.msgT - dt);
    S7.onBoard = true;
    S7.cam = BOSS_CAM;
    A.setCam(S7.cam);
    S7.px = lerp(S7.px, S7.cam + 236, Math.min(1, dt * 1.6));
    S7.py = lerp(S7.py, 146, Math.min(1, dt * 1.6));
    if (S7.rescueT > 1.6 && S7.line < 1) S7.line = 1;
    if (S7.rescueT > 3.4 && S7.line < 2) S7.line = 2;
    if (S7.rescueT > 5.2 && S7.line < 3) S7.line = 3;
    if (S7.rescueT > 7.0 || ((jumpEdge || shootEdge) && S7.rescueT > 2.2 && S7.line >= 3)) {
      A.setState("clear");
      S7.clearT = 0;
    } else if ((jumpEdge || shootEdge) && S7.rescueT > 1.2) {
      S7.line = Math.min(3, S7.line + 1);
      S7.rescueT = Math.max(S7.rescueT, 1.6 + S7.line * 1.6);
    }
  }

  function tick(dt) {
    var A = api();
    if (!A || A.G.level !== 7) return;
    if (!S7) begin();
    var G = A.G;
    if (G.state === "intro") {
      if (G.st > 2.4 || jumpEdge || held.shoot) {
        A.setState("play");
        S7.msg = "GO!";
        S7.msgT = 1;
      }
    } else if (G.state === "play") {
      if (!G.paused) {
        if (S7.phase === "boss") updateBoss(dt);
        else if (S7.phase === "rescue") updateRescue(dt);
        else updatePlay(dt);
      }
    } else if (G.state === "dead") {
      if (G.st > 1.6) {
        if (G.lives > 0) respawn();
        else {
          A.setState("over");
          if (G.score > G.hi) {
            G.hi = G.score;
            try { localStorage.setItem("ssk_hi", String(G.hi)); } catch (e) {}
          }
        }
      }
    } else if (G.state === "over") {
      if ((jumpEdge || held.shoot) && G.st > 0.8) {
        G.lives = 3;
        A.pl.hp = 10;
        respawn();
      }
    } else if (G.state === "clear") {
      S7.clearT += dt;
      if (S7.clearT > 2.6 || ((jumpEdge || held.shoot) && S7.clearT > 0.8)) {
        G.vb = G.score;
        G.vl = G.lives;
        G.score += 25000 + G.lives * 5000;
        A.setState("victory");
        A.music("");
      }
    } else if (G.state === "victory") {
      if ((G.st > 6 && (jumpEdge || held.shoot)) || G.st > 11) {
        A.setState("poster");
        A.onPoster(true);
        A.sfx.board();
      }
    }
    jumpEdge = shootEdge = boardEdge = medEdge = false;
  }

  function px(ctx, x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  }

  function drawBoard(ctx, x, y, face) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (face < 0) ctx.scale(-1, 1);
    px(ctx, -15, 0, 30, 4, "#ff4fd8");
    px(ctx, -13, 0, 26, 1, "#ffb0f0");
    px(ctx, -12, 1, 18, 1, "#4ff0ff");
    px(ctx, -15, 3, 30, 1, "#8a1f78");
    px(ctx, -10, 4, 3, 2, "#4ff0ff");
    px(ctx, 6, 4, 3, 2, "#4ff0ff");
    ctx.restore();
  }

  function drawXabriel(ctx, x, y, face, onBoard, hurt) {
    var bob = 0;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (face < 0) ctx.scale(-1, 1);
    /* Same upright rider proportions as Santt/ROS: head, torso, straight legs, level board. */
    px(ctx, -8, 8 + bob, 5, 12, "#2a2f40");
    px(ctx, 3, 8 + bob, 5, 12, "#1a1d28");
    px(ctx, -9, 19 + bob, 6, 4, "#d9e0ee");
    px(ctx, 3, 19 + bob, 6, 4, "#eef2fa");
    px(ctx, -9, 22 + bob, 6, 1, "#3a3f55");
    px(ctx, 3, 22 + bob, 6, 1, "#3a3f55");
    px(ctx, -7, -2 + bob, 14, 12, "#1a1d28");
    px(ctx, -7, -2 + bob, 3, 12, "#2a2f40");
    px(ctx, 4, -2 + bob, 3, 12, "#12141c");
    px(ctx, -2, 2 + bob, 4, 4, "#ff4fd8");
    px(ctx, -1, 3 + bob, 2, 2, "#ffd0f4");
    px(ctx, -12, 0 + bob, 5, 8, "#1a1d28");
    px(ctx, 7, 0 + bob, 5, 8, "#12141c");
    px(ctx, -13, 7 + bob, 5, 4, "#e8eef8");
    px(ctx, 8, 7 + bob, 5, 4, "#d9e0ee");
    px(ctx, -7, -4 + bob, 14, 2, "#9aa3b8");
    ctx.fillStyle = hurt ? "#c5cede" : "#e8eef8";
    ctx.beginPath();
    ctx.arc(0, -12 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#9aa6bc";
    ctx.beginPath();
    ctx.arc(2, -10 + bob, 7, 0.15, 1.5);
    ctx.fill();
    px(ctx, -4, -19 + bob, 3, 2, "#ffffff");
    px(ctx, -8, -15 + bob, 16, 5, "#0b0716");
    px(ctx, -7, -13 + bob, 14, 1, "#ff4fd8");
    px(ctx, -6, -9 + bob, 3, 3, "#ff9ae8");
    px(ctx, 3, -9 + bob, 3, 3, "#ff9ae8");
    px(ctx, -4, -6 + bob, 8, 3, "#1a1d28");
    px(ctx, -3, -5 + bob, 1, 1, "#e8eef8");
    px(ctx, -1, -6 + bob, 1, 1, "#e8eef8");
    px(ctx, 1, -5 + bob, 1, 1, "#e8eef8");
    px(ctx, 3, -6 + bob, 1, 1, "#e8eef8");
    ctx.restore();
    if (onBoard) drawBoard(ctx, x, y + 24, face);
  }

  function drawRock(ctx, m, cam) {
    var x = Math.round(m.x - cam), y = Math.round(m.y), r = m.r;
    ctx.fillStyle = "#0b0716";
    ctx.beginPath();
    ctx.arc(x, y, r + 1, 0, Math.PI * 2);
    ctx.fill();
    if (m.kind === "comet") {
      ctx.fillStyle = "rgba(255,170,70,0.35)";
      ctx.fillRect(x + 4, y - 2, 16, 4);
      ctx.fillStyle = "rgba(255,220,120,0.55)";
      ctx.fillRect(x + 8, y - 1, 12, 2);
      ctx.fillStyle = m.flash > 0 ? "#ffffff" : "#a86432";
    } else {
      ctx.fillStyle = m.flash > 0 ? "#ffffff" : "#7d869c";
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = m.kind === "comet" ? "#e0a060" : "#b7c0d4";
    ctx.fillRect(x - 3, y - r + 2, 4, 2);
    ctx.fillStyle = m.kind === "comet" ? "#6a3a18" : "#4a5268";
    ctx.fillRect(x + 1, y + 1, 3, 2);
    ctx.fillRect(x - 4, y + 2, 2, 2);
  }

  function drawSaucer(ctx, s, cam, t) {
    var x = Math.round(s.x - cam), y = Math.round(s.y);
    if (s.beam > 0) {
      ctx.fillStyle = "rgba(79,240,255,0.2)";
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 6);
      ctx.lineTo(x + 6, y + 6);
      ctx.lineTo(x + 20, y + 44);
      ctx.lineTo(x - 20, y + 44);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#0b0716";
    ctx.fillRect(x - 14, y - 4, 28, 10);
    ctx.fillStyle = s.flash > 0 ? "#ffffff" : "#9aa3b8";
    ctx.fillRect(x - 13, y - 3, 26, 8);
    ctx.fillStyle = "#4ff0ff";
    ctx.fillRect(x - 6, y - 8, 12, 6);
    ctx.fillStyle = s.kind === "tractor" ? "#4ff0ff" : "#ff4fd8";
    ctx.fillRect(x - 2, y - 6, 4, 2);
    ctx.fillStyle = Math.floor(t * 8) % 2 ? "#ffe066" : "#ff9a3d";
    ctx.fillRect(x - 12, y + 1, 2, 2);
    ctx.fillRect(x + 10, y + 1, 2, 2);
  }

  function drawLounge(ctx, cam, t) {
    var x = Math.round(END_X - 18 - cam);
    if (x < -120 || x > 440) return;
    ctx.fillStyle = "#4e566c";
    ctx.beginPath();
    ctx.arc(x + 46, 158, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8d96ac";
    ctx.beginPath();
    ctx.arc(x + 24, 140, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2c3348";
    ctx.beginPath();
    ctx.arc(x + 68, 180, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#120e22";
    ctx.fillRect(x + 8, 104, 72, 38);
    ctx.fillStyle = "#ff4fd8";
    ctx.fillRect(x + 6, 100, 76, 4);
    ctx.fillStyle = Math.floor(t * 3) % 2 ? "#ffe9a0" : "#ffd36a";
    ctx.fillRect(x + 14, 110, 16, 12);
    ctx.fillRect(x + 36, 110, 16, 12);
    ctx.fillRect(x + 58, 110, 16, 12);
    ctx.fillStyle = "#fff6d0";
    ctx.fillRect(x + 20, 126, 40, 10);
    ctx.fillStyle = "#2a2030";
    for (var k = 0; k < 7; k++) ctx.fillRect(x + 22 + k * 5, 128, 3, 6);
    ctx.fillStyle = "rgba(255,233,160,0.18)";
    ctx.fillRect(x + 12, 108, 64, 28);
  }

  function drawVov(ctx, b, cam, t) {
    if (!b) return;
    var x = Math.round(b.x - cam), y = Math.round(b.y);
    ctx.save();
    ctx.globalAlpha = b.fade;
    for (var i = 0; i < 12; i++) {
      var sx = x - 20 + (i % 6) * 7 + Math.sin(t * 3 + i) * 4;
      var sy = y + 16 + Math.floor(i / 6) * 8 + Math.cos(t * 2 + i) * 3;
      ctx.fillStyle = i % 2 ? "rgba(186,110,255,0.6)" : "rgba(112,52,190,0.48)";
      ctx.fillRect(Math.round(sx), Math.round(sy), 10, 11);
    }
    ctx.fillStyle = b.flash > 0 ? "#ffffff" : "#6a3aa8";
    ctx.fillRect(x - 13, y + 8, 26, 16);
    ctx.fillStyle = "#8a52d0";
    ctx.fillRect(x - 13, y + 8, 26, 3);
    ctx.fillStyle = "#ff3b5a";
    ctx.fillRect(x - 10, y + 12, 3, 3);
    ctx.fillStyle = "#c86bff";
    ctx.beginPath();
    ctx.arc(x - 3, y + 18, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ff4fd8";
    ctx.beginPath();
    ctx.arc(x + 8, y + 19, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(220,230,255,0.3)";
    ctx.beginPath();
    ctx.arc(x, y - 8, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e8f0ff";
    ctx.beginPath();
    ctx.arc(x, y - 8, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#7a2ad0";
    ctx.beginPath();
    ctx.ellipse(x, y - 8, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#14061f";
    ctx.fillRect(x - 1, y - 16, 3, 16);
    if (b.mode === "beam" && b.modeT > 0.72) {
      ctx.strokeStyle = "rgba(255,79,216,0.75)";
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + Math.cos(b.aim) * 160, y - 8 + Math.sin(b.aim) * 160);
      ctx.stroke();
    }
    if (b.mode === "tendril" && b.tendril > 0) {
      ctx.strokeStyle = "rgba(186,120,255,0.9)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 10);
      ctx.quadraticCurveTo(x - 40, y + 24, x - 18 - b.tendril * 86, y + 12 + Math.sin(t * 6) * 8);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
    ctx.restore();
    var ox = Math.round(b.orbX - cam), oy = Math.round(b.orbY);
    ctx.save();
    ctx.globalAlpha = Math.max(0.45, b.fade);
    ctx.strokeStyle = "#120814";
    ctx.beginPath();
    ctx.moveTo(ox - 6, oy + 2);
    ctx.quadraticCurveTo(ox - 12, oy - 8, ox - 4, oy - 10);
    ctx.moveTo(ox + 6, oy);
    ctx.quadraticCurveTo(ox + 13, oy + 6, ox + 5, oy + 11);
    ctx.stroke();
    ctx.fillStyle = "rgba(230,236,255,0.4)";
    ctx.beginPath();
    ctx.arc(ox, oy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f4f7ff";
    ctx.beginPath();
    ctx.arc(ox, oy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ff4fd8";
    ctx.beginPath();
    ctx.ellipse(ox, oy, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a0820";
    ctx.fillRect(ox - 1, oy - 3, 2, 6);
    ctx.restore();
  }

  function drawMina(ctx, x, y, t) {
    x = Math.round(x);
    y = Math.round(y);
    px(ctx, x - 8, y + 10, 16, 18, "#d5deea");
    px(ctx, x - 7, y + 11, 14, 3, "#f4f7ff");
    px(ctx, x - 5, y + 16, 2, 2, "#ffffff");
    px(ctx, x + 3, y + 20, 2, 2, "#ffffff");
    px(ctx, x - 10, y + 10, 4, 8, "#9ad4ff");
    px(ctx, x + 6, y + 10, 4, 8, "#9ad4ff");
    px(ctx, x - 10, y + 14, 4, 2, "#d9e0ee");
    px(ctx, x + 6, y + 14, 4, 2, "#d9e0ee");
    px(ctx, x - 4, y + 27, 3, 5, "#9ad4ff");
    px(ctx, x + 2, y + 27, 3, 5, "#9ad4ff");
    px(ctx, x - 6, y - 2, 12, 12, "#9ad4ff");
    px(ctx, x - 7, y - 10, 14, 9, "#1a1d28");
    px(ctx, x - 8, y - 4, 3, 12, "#1a1d28");
    px(ctx, x + 1, y - 10, 2, 12, "#f7fbff");
    px(ctx, x - 4, y + 2, 2, 2, "#16324c");
    px(ctx, x + 2, y + 2, 2, 2, "#16324c");
    if (Math.floor(t * 4) % 2) px(ctx, x + 9, y + 12, 1, 1, "#ffffff");
  }

  function drawSpace(ctx, cam, t) {
    ensureStars();
    ctx.fillStyle = "#03020a";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(88, 42, 120, 0.16)";
    ctx.beginPath();
    ctx.ellipse(90 - (cam * 0.04) % 80, 70, 70, 28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(40, 70, 130, 0.14)";
    ctx.beginPath();
    ctx.ellipse(280 - (cam * 0.07) % 90, 140, 80, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var sx = ((s.x - cam * (0.12 + s.l * 0.1)) % 420 + 420) % 420;
      ctx.fillStyle = s.c;
      ctx.fillRect(Math.floor(sx), s.y, s.l === 2 ? 2 : 1, 1);
    }
  }

  function draw() {
    var A = api();
    if (!A || !S7) return;
    var ctx = A.ctx();
    var G = A.G, P = A.pl;
    var cam = S7.cam;
    var i, m, s, sh, p;
    ctx.imageSmoothingEnabled = false;
    drawSpace(ctx, cam, G.t);

    for (i = 0; i < S7.plats.length; i++) {
      p = S7.plats[i];
      var platX = Math.round(p.x - cam);
      if (platX < -60 || platX > 400) continue;
      px(ctx, platX, p.y, p.w, 6, "#7f8fb5");
      px(ctx, platX, p.y, p.w, 1, "#eef4ff");
      px(ctx, platX, p.y + 5, p.w, 1, "#3a4570");
      px(ctx, platX + (p.w >> 1) - 2, p.y + 2, 4, 2, "#4ff0ff");
    }

    for (i = 0; i < S7.picks.length; i++) {
      p = S7.picks[i];
      if (p.got) continue;
      var kx = Math.round(p.x - cam), ky = Math.round(p.y + Math.sin(G.t * 4 + i) * 2);
      ctx.fillStyle = p.kind === "tri" ? "#ff4fd8" : p.kind === "board" ? "#ff9ae8" : "#6dff5a";
      ctx.fillRect(kx - 4, ky - 4, 8, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(kx - 2, ky - 2, 3, 3);
    }

    for (i = 0; i < S7.meteors.length; i++) {
      m = S7.meteors[i];
      if (m.dead) continue;
      if (m.x < cam - 28 || m.x > cam + 420) continue;
      drawRock(ctx, m, cam);
    }
    for (i = 0; i < S7.saucers.length; i++) {
      s = S7.saucers[i];
      if (s.dead) continue;
      if (s.x < cam - 30 || s.x > cam + 420) continue;
      drawSaucer(ctx, s, cam, G.t);
    }
    for (i = 0; i < S7.shots.length; i++) {
      sh = S7.shots[i];
      var lx = Math.round(sh.x - cam), ly = Math.round(sh.y);
      ctx.fillStyle = sh.tri ? "rgba(255,154,232,0.35)" : "rgba(255,79,216,0.35)";
      ctx.fillRect(lx - 7, ly - 3, 14, 6);
      ctx.fillStyle = sh.tri ? "#ff9ae8" : "#ff4fd8";
      ctx.fillRect(lx - 5, ly - 1, 10, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(lx - 1, ly - 1, 3, 2);
    }
    for (i = 0; i < S7.eShots.length; i++) {
      sh = S7.eShots[i];
      ctx.fillStyle = "rgba(255,80,80,0.35)";
      ctx.fillRect(Math.round(sh.x - cam) - 5, Math.round(sh.y) - 2, 10, 4);
      ctx.fillStyle = "#ff3b3b";
      ctx.fillRect(Math.round(sh.x - cam) - 3, Math.round(sh.y) - 1, 6, 2);
    }
    for (i = 0; i < S7.parts.length; i++) {
      p = S7.parts[i];
      ctx.globalAlpha = Math.max(0, p.life * 3);
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x - cam), Math.round(p.y), p.s || 2, p.s || 2);
    }
    ctx.globalAlpha = 1;

    drawLounge(ctx, cam, G.t);
    if (S7.cam > END_X - 420) A.text(ctx, "SILVER METEOR", END_X + 28 - cam, 90, "#ffe9a0", 1, "center", "#0b0716");
    if (S7.boss) {
      drawVov(ctx, S7.boss, cam, G.t);
      if (S7.boss.solid) A.text(ctx, "029", S7.boss.x - cam + 5, S7.boss.y + 12, "#f4e8ff", 1, "center", "#0b0716");
    }
    if ((S7.phase === "rescue" || G.state === "clear") && G.state !== "victory") drawMina(ctx, S7.cam + 304 - cam, 124, G.t);

    if (G.state !== "victory" && !P.dead && (S7.inv <= 0 || Math.floor(G.t * 16) % 2 === 0)) {
      if (S7.onBoard) {
        for (i = S7.trail.length - 1; i >= 1; i--) {
          ctx.globalAlpha = 0.28 - i * 0.04;
          drawXabriel(ctx, S7.trail[i].x - cam, S7.trail[i].y, S7.face, true, false);
        }
        ctx.globalAlpha = 1;
      }
      drawXabriel(ctx, S7.px - cam, S7.py, S7.face, S7.onBoard, S7.hurt > 0);
    }

    ctx.fillStyle = "rgba(3,2,10,0.65)";
    ctx.fillRect(4, 4, 108, 22);
    A.text(ctx, "XABRIEL", 7, 6, "#ff9ae8", 1, "left", "#0b0716");
    A.text(ctx, "X" + Math.max(0, G.lives), 62, 6, "#ffffff", 1, "left", "#0b0716");
    for (i = 0; i < 10; i++) {
      ctx.fillStyle = "#0b0716";
      ctx.fillRect(7 + i * 9, 16, 8, 7);
      ctx.fillStyle = i < P.hp ? (P.hp <= 3 ? "#ff3b5a" : "#6dff5a") : "#2a2f40";
      ctx.fillRect(8 + i * 9, 17, 6, 5);
    }
    A.text(ctx, String(G.score).padStart(6, "0"), 378, 6, "#ffffff", 1, "right", "#0b0716");
    ctx.fillStyle = "rgba(3,2,10,0.65)";
    ctx.fillRect(118, 4, 168, 22);
    A.text(ctx, "VISOR LASER", 122, 6, "#ff4fd8", 1, "left", "#0b0716");
    A.text(ctx, "TRI X" + S7.tri, 122, 16, S7.tri ? "#ff9ae8" : "#5a6378", 1, "left", "#0b0716");
    A.text(ctx, "BD X" + S7.boards, 176, 16, S7.boards ? "#ffffff" : "#5a6378", 1, "left", "#0b0716");
    A.text(ctx, S7.onBoard ? "BOARD ON" : S7.onPlat ? "PRESS BOARD" : "FALLING", 214, 16, S7.onBoard ? "#4ff0ff" : "#ffcc33", 1, "left", "#0b0716");

    var prog = S7.phase === "maze" ? clamp(S7.cam / (END_X - 300), 0, 1) : 1;
    ctx.fillStyle = "rgba(3,2,10,0.7)";
    ctx.fillRect(70, 200, 244, 10);
    ctx.fillStyle = "#ff4fd8";
    ctx.fillRect(72, 202, Math.round(240 * prog), 6);
    if (S7.boss) {
      ctx.fillStyle = "rgba(3,2,10,0.75)";
      ctx.fillRect(60, 186, 264, 12);
      A.text(ctx, "VOV 029", 64, 188, "#d8b4ff", 1, "left", "#0b0716");
      ctx.fillStyle = "#0b0716";
      ctx.fillRect(130, 189, 186, 6);
      ctx.fillStyle = S7.boss.solid ? "#b48cff" : "#5a3a78";
      ctx.fillRect(131, 190, Math.round(184 * Math.max(0, S7.boss.hp) / S7.boss.max), 4);
    }
    if (S7.phase === "rescue" && G.state !== "victory" && G.state !== "clear") {
      ctx.fillStyle = "rgba(3,2,10,0.72)";
      ctx.fillRect(16, 168, 352, 28);
      var lines = [
        "MINA: THE LOUNGE WENT QUIET IN THE STORM.",
        "MINA: YOU MADE IT THROUGH. THE KEYS ARE WARM.",
        "MINA: WELCOME BACK, RIDER. THE SILVER COMET PLAYS ON."
      ];
      A.text(ctx, lines[Math.max(0, S7.line - 1)] || "XABRIEL LANDS AT THE LOUNGE", 192, 178, "#ffffff", 1, "center", "#0b0716");
    }
    if (S7.msgT > 0) A.text(ctx, S7.msg, 192, 40, "#ffcc33", 1, "center", "#0b0716");

    if (G.state === "intro") {
      ctx.fillStyle = "rgba(3,2,10,0.45)";
      ctx.fillRect(0, 0, W, H);
      A.text(ctx, "STAGE 7: XABRIEL", 192, 64, "#ffcc33", 2, "center", "#0b0716");
      A.text(ctx, "METEOR STORM", 192, 86, "#ff4fd8", 2, "center", "#0b0716");
      A.text(ctx, "REACH THE SILVER METEOR LOUNGE", 192, 114, "#ffffff", 1, "center", "#0b0716");
      A.text(ctx, A.touch ? "FALL? LAND, THEN PRESS BOARD" : "FALL? LAND, THEN C/K FOR BOARD", 192, 130, "#8e98b0", 1, "center", "");
    }
    if (G.state === "clear") {
      ctx.fillStyle = "rgba(3,2,10,0.55)";
      ctx.fillRect(0, 0, W, H);
      A.text(ctx, "STAGE 7 CLEAR!", 192, 70, "#6dff5a", 3, "center", "#0b0716");
      A.text(ctx, "SILVER METEOR LOUNGE  +10000", 192, 104, "#ffffff", 1, "center", "#0b0716");
      A.text(ctx, "MINA IS SAFE", 192, 122, "#ffcc33", 1, "center", "#0b0716");
    }
    if (G.state === "victory") {
      ctx.fillStyle = "#03020a";
      ctx.fillRect(0, 0, W, H);
      A.text(ctx, "METEOR STORM CLEARED", 192, 28, "#ffffff", 2, "center", "#0b0716");
      A.text(ctx, "THE GALAXY IS SAFE", 192, 52, "#ffcc33", 2, "center", "#0b0716");
      drawXabriel(ctx, 150, 100, 1, true, false);
      drawMina(ctx, 230, 96, G.t);
      if (G.st > 2.6) {
        A.text(ctx, "SCORE        " + G.vb, 120, 162, "#ffffff", 1, "left", "#0b0716");
        A.text(ctx, "METEOR STORM +25000", 120, 172, "#ffffff", 1, "left", "#0b0716");
        A.text(ctx, "LIVES " + G.vl + " X 5000 +" + G.vl * 5000, 120, 182, "#ffffff", 1, "left", "#0b0716");
        A.text(ctx, "TOTAL        " + G.score, 120, 194, "#4ff0ff", 1, "left", "#0b0716");
      }
      if (G.st > 5.5) A.text(ctx, A.touch ? "PRIZE UNLOCKED! TAP OK" : "PRIZE UNLOCKED! PRESS JUMP", 192, 206, "#ffcc33", 1, "center", "#0b0716");
    }
    if (G.state === "over") {
      ctx.fillStyle = "rgba(3,2,10,0.7)";
      ctx.fillRect(0, 0, W, H);
      A.text(ctx, "GAME OVER", 192, 70, "#ff3b5a", 3, "center", "#0b0716");
      A.text(ctx, "SCORE " + G.score, 192, 104, "#ffffff", 1, "center", "#0b0716");
      A.text(ctx, A.touch ? "TAP OK OR JUMP TO RETRY" : "PRESS JUMP / ENTER TO RETRY", 192, 130, "#ffcc33", 1, "center", "#0b0716");
    }
    if (G.state === "dead") A.text(ctx, "XABRIEL DOWN", 192, 96, "#ff9ae8", 2, "center", "#0b0716");
    if (G.paused && G.state === "play") {
      ctx.fillStyle = "rgba(3,2,10,0.6)";
      ctx.fillRect(0, 0, W, H);
      A.text(ctx, "PAUSED", 192, 96, "#ffffff", 3, "center", "#0b0716");
    }
    if ((G.flash > 0 || S7.flash > 0) && G.state === "play") {
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(0, 0, W, H);
    }
  }

  function boot() {
    if (!window.__SSAPI) {
      setTimeout(boot, 30);
      return;
    }
    bindHeld();
    window.__XAB = {
      begin: begin,
      tick: tick,
      draw: draw,
      gapY: gapY,
      state: function () { return S7; },
      debug: function () {
        return S7 ? {
          cam: S7.cam, px: S7.px, py: S7.py, onBoard: S7.onBoard, onPlat: S7.onPlat,
          boards: S7.boards, lives: api().G.lives, hp: api().pl.hp, state: api().G.state,
          tri: S7.tri, end: END_X, check: S7.check, phase: S7.phase,
          bossHp: S7.boss ? S7.boss.hp : null, bossSolid: S7.boss ? S7.boss.solid : null,
          line: S7.line, rocks: S7.meteors.filter(function (m) { return !m.dead; }).length
        } : null;
      },
      knock: function () { if (S7 && S7.onBoard) knockOff(); },
      warpBoss: function () {
        if (!S7) begin();
        api().setState("play");
        startBoss();
      }
    };
    var q = location.search || "";
    if (/[?&](stage=7|xabriel)(?:&|$)/.test(q)) {
      try {
        var A = api();
        A.prog.u = 7;
        A.prog.done = true;
        A.prog.c = [true, true, true, true, true, true, false];
        A.saveProg();
      } catch (e) {}
      begin();
      if (/[?&]boss=1(?:&|$)/.test(q)) {
        api().setState("play");
        startBoss();
      }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

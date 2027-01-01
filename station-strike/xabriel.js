/* Stage 7: Xabriel: Meteor Storm. Preview-only add-on for Station Strike. */
(function () {
  "use strict";

  var W = 384, H = 216;
  var END_X = 2920;
  var BOSS_CAM = END_X - 300;
  var held = { up: false, down: false, left: false, right: false, jump: false, shoot: false, board: false, med: false };
  var jumpEdge = false, shootEdge = false, boardEdge = false, medEdge = false;
  var started = false;
  var S7 = null;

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
      if (!k || !(k in held) && k !== "up" && k !== "down") return;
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

  function gapY(x) {
    if (x < 280) return 108;
    if (x < 620) return 108 + Math.sin((x - 280) / 70) * 28;
    if (x < 980) return 78 + (x - 620) / 360 * 64;
    if (x < 1320) return 142 - (x - 980) / 340 * 70;
    if (x < 1680) return 72 + Math.sin((x - 1320) / 55) * 36;
    if (x < 2060) return 118 + Math.sin((x - 1680) / 48) * 42;
    if (x < 2440) return 96 + Math.cos((x - 2060) / 42) * 38;
    if (x < 2780) return 110 + Math.sin((x - 2440) / 36) * 46;
    return 108;
  }

  function gapH(x) {
    if (x < 400) return 78;
    if (x < 1100) return 68;
    if (x < 1800) return 58;
    if (x < 2500) return 52;
    return 48;
  }

  function makeMeteor(x, y, r, hp, vx, vy, hard) {
    return { x: x, y: y, r: r, hp: hp, max: hp, vx: vx || 0, vy: vy || 0, hard: !!hard, flash: 0, spin: Math.random() * 6 };
  }

  function buildWorld() {
    var meteors = [];
    var x, y, gh, gy, side;
    for (x = 220; x < END_X - 80; x += x < 900 ? 78 : x < 1800 ? 68 : 58) {
      gy = gapY(x);
      gh = gapH(x);
      var top = gy - gh / 2;
      var bot = gy + gh / 2;
      for (y = 18; y < top - 8; y += 22) {
        var rr = 9 + ((x + y) % 7);
        meteors.push(makeMeteor(x + ((y / 22) % 2) * 8, y, rr, rr > 13 ? 3 : 2, 0, 0, rr > 14));
      }
      for (y = bot + 10; y < 200; y += 22) {
        rr = 9 + ((x * 3 + y) % 7);
        meteors.push(makeMeteor(x - ((y / 22) % 2) * 7, y, rr, rr > 13 ? 3 : 2, 0, 0, rr > 14));
      }
      if (x > 700 && Math.floor(x / 78) % 4 === 0) {
        meteors.push(makeMeteor(x + 28, gy, 11, 2, -12, Math.sin(x) * 10, false));
      }
      if (x > 1500 && Math.floor(x / 68) % 5 === 0) {
        side = Math.sin(x * 0.02) > 0 ? -1 : 1;
        meteors.push(makeMeteor(x + 18, gy + side * (gh * 0.22), 10, 2, -18, side * 16, false));
      }
    }
    var saucers = [
      { x: 540, y: 70, kind: "laser", hp: 6 },
      { x: 1180, y: 150, kind: "tractor", hp: 7 },
      { x: 1760, y: 64, kind: "laser", hp: 7 },
      { x: 2280, y: 148, kind: "tractor", hp: 8 },
      { x: 2680, y: 80, kind: "laser", hp: 8 }
    ].map(function (s) {
      return { x: s.x, y: s.y, baseY: s.y, kind: s.kind, hp: s.hp, max: s.hp, cd: 1.2, beam: 0, flash: 0, dead: false, t: Math.random() * 4 };
    });
    var plats = [
      { x: 860, y: 168, w: 46 },
      { x: 1540, y: 160, w: 42 },
      { x: 2140, y: 170, w: 44 },
      { x: 2560, y: 158, w: 40 }
    ];
    var picks = [
      { x: 400, y: 108, kind: "tri" },
      { x: 1040, y: 120, kind: "med" },
      { x: 1480, y: 80, kind: "tri" },
      { x: 1980, y: 130, kind: "med" },
      { x: 2460, y: 100, kind: "tri" }
    ];
    return { meteors: meteors, saucers: saucers, plats: plats, picks: picks };
  }

  function resetRun(keepScore) {
    var A = api();
    var G = A.G, P = A.pl;
    var world = buildWorld();
    S7 = {
      cam: 0,
      px: 78,
      py: 108,
      vx: 0,
      vy: 0,
      face: 1,
      onBoard: true,
      fall: false,
      remount: 0,
      boardX: 78,
      boardY: 120,
      inv: 1.2,
      shootCd: 0,
      tri: 2,
      shots: [],
      eShots: [],
      parts: [],
      meteors: world.meteors,
      saucers: world.saucers,
      plats: world.plats,
      picks: world.picks,
      tractor: null,
      struggle: 0,
      check: 0,
      clearT: 0,
      msg: "METEOR STORM",
      msgT: 2.2,
      scroll: 44,
      hurt: 0,
      phase: "maze",
      boss: null,
      rescueT: 0,
      line: 0
    };
    G.level = 7;
    G.paused = false;
    if (!keepScore) {
      G.score = G.score || 0;
    }
    P.hp = 10;
    P.dead = false;
    P.x = S7.px;
    P.y = S7.py;
    A.setCam(0);
    A.music("sky");
  }

  function begin(fromContinue) {
    var A = api();
    if (!A) return;
    A.G.level = 7;
    A.G.part = 0;
    if (!fromContinue) {
      A.G.lives = Math.max(1, A.G.lives || 3);
    }
    resetRun(!!fromContinue);
    A.setState("intro");
    started = true;
  }

  function respawn() {
    var A = api();
    var ck = S7.check;
    resetRun(true);
    S7.check = ck;
    if (ck >= 3) {
      startBoss(true);
    } else {
      S7.cam = ck === 0 ? 0 : ck === 1 ? 980 : 1960;
      S7.px = S7.cam + 78;
      S7.py = gapY(S7.px);
    }
    S7.inv = 1.6;
    A.setCam(S7.cam);
    A.setState("play");
    A.G.paused = false;
  }

  function startBoss(keep) {
    var A = api();
    if (!keep) {
      S7.phase = "boss";
      S7.check = 3;
    } else {
      S7.phase = "boss";
    }
    S7.cam = BOSS_CAM;
    S7.scroll = 0;
    S7.px = S7.cam + 70;
    S7.py = 120;
    S7.vx = 0;
    S7.vy = 0;
    S7.onBoard = true;
    S7.fall = false;
    S7.tractor = null;
    S7.eShots = [];
    S7.shots = [];
    S7.saucers.forEach(function (s) { s.dead = true; });
    S7.meteors = [
      makeMeteor(S7.cam + 150, 46, 12, 99, 10, 8, true),
      makeMeteor(S7.cam + 210, 176, 11, 99, -8, -10, true),
      makeMeteor(S7.cam + 300, 58, 10, 99, -12, 6, true)
    ];
    S7.boss = {
      x: S7.cam + 214,
      y: 88,
      hp: 36,
      max: 36,
      flash: 0,
      fade: 1,
      fadeT: 0,
      solid: true,
      mode: "drift",
      modeT: 1.4,
      aim: 0,
      tendril: 0,
      orbX: S7.cam + 292,
      orbY: 70,
      orbCd: 1.6,
      t: 0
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

  function updateBoss(dt) {
    var A = api();
    var G = A.G, P = A.pl;
    var b = S7.boss;
    var input = analog();
    var i, m, sh;
    S7.onBoard = true;
    S7.cam = BOSS_CAM;
    A.setCam(S7.cam);

    var ax = input.x * 200;
    var ay = input.y * 180;
    S7.vx += clamp(ax - S7.vx, -980 * dt, 980 * dt);
    S7.vy += clamp(ay - S7.vy, -980 * dt, 980 * dt);
    if (!input.x) S7.vx *= Math.pow(0.04, dt);
    if (!input.y) S7.vy *= Math.pow(0.04, dt);
    S7.px = clamp(S7.px + S7.vx * dt, S7.cam + 22, S7.cam + 210);
    S7.py = clamp(S7.py + S7.vy * dt, 36, 176);
    if (input.x) S7.face = input.x > 0 ? 1 : -1;

    S7.inv = Math.max(0, S7.inv - dt);
    S7.shootCd = Math.max(0, S7.shootCd - dt);
    S7.hurt = Math.max(0, S7.hurt - dt);
    S7.msgT = Math.max(0, S7.msgT - dt);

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
    if (b.fadeT > 4.2) {
      b.fadeT = 0;
      b.solid = false;
      S7.msg = "VOV FADES";
      S7.msgT = 0.8;
    }
    if (!b.solid && b.fadeT > 1.35) b.solid = true;
    b.fade = b.solid ? 1 : 0.28 + Math.sin(G.t * 14) * 0.08;

    b.x = S7.cam + 198 + Math.sin(b.t * 0.7) * 22;
    b.y = 84 + Math.sin(b.t * 1.1) * 22;
    b.orbX = b.x + 28 + Math.sin(b.t * 1.7) * 7;
    b.orbY = b.y - 30 + Math.cos(b.t * 1.4) * 6;

    b.modeT -= dt;
    if (b.mode === "drift" && b.modeT <= 0 && b.solid) {
      var pick = Math.floor(b.t * 3) % 3;
      b.mode = pick === 0 ? "beam" : pick === 1 ? "tendril" : "orb";
      b.modeT = b.mode === "beam" ? 1.55 : b.mode === "tendril" ? 1.45 : 1.2;
      b.aim = Math.atan2(S7.py - b.y, S7.px - b.x);
      if (b.mode === "beam") { S7.msg = "EYE BEAM"; S7.msgT = 0.7; }
      if (b.mode === "tendril") { S7.msg = "SMOKE SWIPE"; S7.msgT = 0.7; }
    }
    if (b.mode !== "drift" && b.modeT <= 0) {
      b.mode = "drift";
      b.modeT = 1.15;
      b.tendril = 0;
    }

    if (b.mode === "beam" && b.modeT < 0.7 && b.modeT > 0.62 && b.solid) {
      S7.eShots.push({
        x: b.x - 10, y: b.y - 4,
        vx: Math.cos(b.aim) * 150, vy: Math.sin(b.aim) * 150,
        life: 1.6, kind: "beam"
      });
      A.sfx.laser();
    }
    if (b.mode === "tendril") {
      b.tendril = clamp(1 - b.modeT / 1.45, 0, 1);
      if (b.tendril > 0.55 && b.solid && S7.inv <= 0) {
        var tx = b.x - 18 - b.tendril * 90;
        var ty = b.y + 10 + Math.sin(b.t * 6) * 10;
        if (Math.abs(S7.px - tx) < 16 && Math.abs(S7.py - ty) < 18) hurt(2);
      }
    }
    b.orbCd -= dt;
    if (b.mode === "orb" && b.orbCd <= 0 && b.solid) {
      b.orbCd = 1.1;
      var oa = Math.atan2(S7.py - b.orbY, S7.px - b.orbX);
      S7.eShots.push({
        x: b.orbX, y: b.orbY,
        vx: Math.cos(oa) * 95, vy: Math.sin(oa) * 95,
        life: 2.2, kind: "orb"
      });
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
      if (m.x < S7.cam + 120 || m.x > S7.cam + 340) m.vx *= -1;
      if (m.y < 30 || m.y > 186) m.vy *= -1;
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
      burst(b.x, b.y, ["#b48cff", "#ff4fd8", "#ffffff", "#6a3a9a"], 22);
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
    var landX = S7.cam + 236;
    var landY = 146;
    S7.px = lerp(S7.px, landX, Math.min(1, dt * 1.6));
    S7.py = lerp(S7.py, landY, Math.min(1, dt * 1.6));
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

  function burst(x, y, cols, n) {
    for (var i = 0; i < n; i++) {
      S7.parts.push({
        x: x, y: y,
        vx: (Math.random() - 0.5) * 90,
        vy: (Math.random() - 0.5) * 90,
        life: 0.25 + Math.random() * 0.25,
        c: cols[i % cols.length]
      });
    }
    if (S7.parts.length > 180) S7.parts.splice(0, S7.parts.length - 180);
  }

  function hurt(dmg) {
    var A = api();
    if (S7.inv > 0 || A.pl.dead || A.G.state !== "play") return;
    if (S7.onBoard && S7.phase !== "boss" && S7.phase !== "rescue") {
      S7.onBoard = false;
      S7.fall = true;
      S7.remount = 1.7;
      S7.boardX = S7.px;
      S7.boardY = S7.py + 10;
      S7.vy = 28;
      S7.inv = 1.1;
      S7.msg = "BOARD LOST";
      S7.msgT = 1.1;
      A.sfx.hit();
      burst(S7.px, S7.py + 10, ["#ff4fd8", "#4ff0ff", "#ffffff"], 12);
      return;
    }
    if (S7.phase === "boss" || S7.phase === "rescue") {
      S7.onBoard = true;
      S7.inv = 1.1;
    }
    A.pl.hp -= dmg;
    S7.inv = 1.2;
    S7.hurt = 0.3;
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
    burst(S7.px, S7.py, ["#eef2fa", "#8e98b0", "#ff4fd8"], 16);
  }

  function fireShot(spread) {
    var A = api();
    var angles = spread ? [-0.28, 0, 0.28] : [0];
    for (var i = 0; i < angles.length; i++) {
      S7.shots.push({
        x: S7.px + 16,
        y: S7.py - 2,
        vx: Math.cos(angles[i]) * 280,
        vy: Math.sin(angles[i]) * 280,
        life: 0.7,
        tri: !!spread
      });
    }
    if (spread) A.sfx.zap();
    else A.sfx.shoot();
  }

  function hitMeteor(m, dmg) {
    m.hp -= dmg;
    m.flash = 0.08;
    if (m.hp <= 0) {
      m.dead = true;
      api().G.score += m.hard ? 80 : 40;
      burst(m.x, m.y, ["#c9d1e3", "#ff9a3d", "#ffffff"], 8);
      api().sfx.hit();
    }
  }

  function circleHit(ax, ay, ar, bx, by, br) {
    var dx = ax - bx, dy = ay - by, r = ar + br;
    return dx * dx + dy * dy < r * r;
  }

  function updatePlay(dt) {
    var A = api();
    var G = A.G, P = A.pl;
    var i, m, s, sh, p;
    S7.scroll = 44 + Math.min(18, S7.cam / 180);
    S7.cam += S7.scroll * dt;
    if (S7.cam > END_X - 300) S7.cam = END_X - 300;
    A.setCam(S7.cam);

    if (S7.cam > 980 && S7.check < 1) { S7.check = 1; S7.msg = "CHECKPOINT"; S7.msgT = 1.3; A.sfx.check(); }
    if (S7.cam > 1960 && S7.check < 2) { S7.check = 2; S7.msg = "CHECKPOINT"; S7.msgT = 1.3; A.sfx.check(); }

    var input = analog();
    if (S7.tractor) {
      S7.struggle += (Math.abs(input.x) + Math.abs(input.y) + (jumpEdge || shootEdge || boardEdge ? 1 : 0)) * dt * 2.4;
      var pull = S7.tractor;
      S7.px = lerp(S7.px, pull.x - 10, dt * 1.6);
      S7.py = lerp(S7.py, pull.y + 8, dt * 1.6);
      if (S7.struggle > 1) {
        S7.tractor = null;
        S7.struggle = 0;
        S7.inv = 0.6;
        S7.msg = "BROKE FREE";
        S7.msgT = 0.9;
      }
    } else if (S7.onBoard) {
      var ax = input.x * 210;
      var ay = input.y * 190;
      S7.vx += clamp(ax - S7.vx, -980 * dt, 980 * dt);
      S7.vy += clamp(ay - S7.vy, -980 * dt, 980 * dt);
      if (!input.x) S7.vx *= Math.pow(0.04, dt);
      if (!input.y) S7.vy *= Math.pow(0.04, dt);
      S7.px += (S7.vx + S7.scroll * 0.15) * dt;
      S7.py += S7.vy * dt;
    } else {
      S7.vy += 210 * dt;
      S7.vx += clamp(input.x * 120 - S7.vx, -500 * dt, 500 * dt);
      S7.px += S7.vx * dt;
      S7.py += S7.vy * dt;
      S7.remount -= dt;
      S7.boardX += (S7.scroll * 0.35) * dt;
      S7.boardY += Math.sin(G.t * 4) * 8 * dt;
      var landed = false;
      for (i = 0; i < S7.plats.length; i++) {
        p = S7.plats[i];
        if (S7.vy >= 0 && S7.px > p.x - 8 && S7.px < p.x + p.w + 8 && S7.py + 16 >= p.y && S7.py + 16 <= p.y + 10) {
          S7.py = p.y - 16;
          S7.vy = 0;
          landed = true;
        }
      }
      if ((jumpEdge || circleHit(S7.px, S7.py + 8, 14, S7.boardX, S7.boardY, 12)) && S7.remount > -0.4) {
        S7.onBoard = true;
        S7.fall = false;
        S7.vy = 0;
        S7.msg = "BOARD ON";
        S7.msgT = 0.8;
        A.sfx.board();
      } else if (!landed && S7.remount < -0.2 && jumpEdge) {
        /* late remount still possible if the board is nearby */
        if (Math.abs(S7.px - S7.boardX) < 28 && Math.abs(S7.py - S7.boardY) < 28) {
          S7.onBoard = true;
          S7.fall = false;
          A.sfx.board();
        }
      }
    }

    var minX = S7.cam + 18;
    var maxX = S7.cam + 300;
    S7.px = clamp(S7.px, minX, maxX);
    S7.py = clamp(S7.py, 28, 230);
    if (input.x) S7.face = input.x > 0 ? 1 : -1;

    if (S7.py > 228) die();

    S7.inv = Math.max(0, S7.inv - dt);
    S7.shootCd = Math.max(0, S7.shootCd - dt);
    S7.hurt = Math.max(0, S7.hurt - dt);
    S7.msgT = Math.max(0, S7.msgT - dt);

    if ((held.shoot || A.input.shoot) && S7.shootCd <= 0 && S7.onBoard) {
      fireShot(false);
      S7.shootCd = 0.16;
    }
    if (boardEdge && S7.tri > 0 && S7.onBoard) {
      fireShot(true);
      S7.tri--;
      S7.shootCd = 0.28;
      S7.msg = "TRI-LASER";
      S7.msgT = 0.7;
    }
    if (medEdge) {
      if (P.meds > 0 && P.hp < 10) {
        P.meds--;
        P.hp = Math.min(10, P.hp + 5);
        S7.msg = "+5 HP";
        S7.msgT = 0.8;
        A.sfx.pick();
      }
    }

    for (i = 0; i < S7.shots.length; i++) {
      sh = S7.shots[i];
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt;
      for (var mi = 0; mi < S7.meteors.length; mi++) {
        m = S7.meteors[mi];
        if (m.dead) continue;
        if (circleHit(sh.x, sh.y, 3, m.x, m.y, m.r)) {
          sh.life = 0;
          hitMeteor(m, sh.tri ? 2 : 1);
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
            G.score += 250;
            burst(s.x, s.y, ["#ff4fd8", "#4ff0ff", "#ffffff"], 12);
            A.sfx.boom();
          }
        }
      }
    }
    S7.shots = S7.shots.filter(function (q) { return q.life > 0 && q.x < S7.cam + 400; });

    for (i = 0; i < S7.meteors.length; i++) {
      m = S7.meteors[i];
      if (m.dead) continue;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.spin += dt * 2;
      m.flash = Math.max(0, m.flash - dt);
      if (m.x < S7.cam - 30) m.dead = true;
      if (S7.inv <= 0 && circleHit(S7.px, S7.py, 10, m.x, m.y, m.r - 1)) hurt(2);
    }

    for (i = 0; i < S7.saucers.length; i++) {
      s = S7.saucers[i];
      if (s.dead) continue;
      s.t += dt;
      s.y = s.baseY + Math.sin(s.t * 1.6) * 10;
      s.flash = Math.max(0, s.flash - dt);
      s.cd -= dt;
      var near = Math.hypot(S7.px - s.x, S7.py - s.y);
      if (s.kind === "tractor" && near < 52 && S7.onBoard && S7.inv <= 0) {
        s.beam = 1;
        if (near < 40) {
          S7.tractor = s;
          S7.struggle = 0;
          S7.msg = "TRACTOR! MASH";
          S7.msgT = 1.2;
        }
      } else s.beam = Math.max(0, s.beam - dt);
      if (s.kind === "laser" && s.cd <= 0 && s.x < S7.cam + 340 && s.x > S7.cam - 10) {
        s.cd = 1.35;
        var ang = Math.atan2(S7.py - s.y, S7.px - s.x);
        S7.eShots.push({ x: s.x - 8, y: s.y + 4, vx: Math.cos(ang) * 110, vy: Math.sin(ang) * 110, life: 2.4 });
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
      if (Math.abs(S7.px - p.x) < 16 && Math.abs(S7.py - p.y) < 16) {
        p.got = true;
        if (p.kind === "tri") { S7.tri = Math.min(5, S7.tri + 2); S7.msg = "TRI-LASER +2"; }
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

    P.x = S7.px;
    P.y = S7.py;
    P.hp = P.hp;

    if (S7.phase === "maze" && (S7.px > END_X - 40 || S7.cam >= END_X - 300)) {
      startBoss(false);
    }
  }

  function tick(dt) {
    var A = api();
    if (!A || A.G.level !== 7) return;
    if (!S7) begin(true);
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

  function drawXabriel(ctx, x, y, face, onBoard, hurt) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (face < 0) ctx.scale(-1, 1);
    if (onBoard) {
      ctx.fillStyle = "#3a3f55";
      ctx.fillRect(-14, 14, 28, 4);
      ctx.fillStyle = "#ff4fd8";
      ctx.fillRect(-12, 14, 24, 1);
      ctx.fillStyle = "#4ff0ff";
      ctx.fillRect(-10, 17, 6, 1);
      ctx.fillRect(4, 17, 6, 1);
    }
    ctx.fillStyle = "#1a1d28";
    ctx.fillRect(-7, 4, 14, 12);
    ctx.fillStyle = "#2a2f40";
    ctx.fillRect(-7, 4, 14, 2);
    ctx.fillStyle = "#ff4fd8";
    ctx.fillRect(-2, 8, 4, 4);
    ctx.fillStyle = "#ffd0f4";
    ctx.fillRect(-1, 9, 2, 2);
    ctx.fillStyle = "#12141c";
    ctx.fillRect(-11, 6, 4, 8);
    ctx.fillRect(7, 6, 4, 8);
    ctx.fillStyle = "#c9d1e3";
    ctx.fillRect(-12, 13, 5, 4);
    ctx.fillRect(7, 13, 5, 4);
    ctx.fillStyle = "#8e98b0";
    ctx.fillRect(-11, 14, 3, 2);
    ctx.fillRect(8, 14, 3, 2);
    ctx.fillStyle = "#2a2f40";
    ctx.fillRect(-6, 15, 5, 6);
    ctx.fillRect(1, 15, 5, 6);
    ctx.fillStyle = "#d9e0ee";
    ctx.fillRect(-7, 20, 6, 3);
    ctx.fillRect(1, 20, 6, 3);
    ctx.fillStyle = "#8e98b0";
    ctx.fillRect(-7, 22, 6, 1);
    ctx.fillRect(1, 22, 6, 1);
    ctx.fillStyle = hurt ? "#cfd6e6" : "#e8eef8";
    ctx.beginPath();
    ctx.arc(0, -4, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#9aa6bc";
    ctx.beginPath();
    ctx.arc(2, -2, 7, 0.2, 1.6);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-4, -11, 3, 2);
    ctx.fillStyle = "#0b0716";
    ctx.fillRect(-8, -7, 16, 5);
    ctx.fillStyle = "#ff4fd8";
    ctx.fillRect(-7, -5, 14, 1);
    ctx.fillStyle = "#ff9ae8";
    ctx.fillRect(-6, -1, 3, 3);
    ctx.fillRect(3, -1, 3, 3);
    ctx.fillStyle = "#1a1d28";
    ctx.fillRect(-4, 2, 8, 3);
    ctx.fillStyle = "#e8eef8";
    ctx.fillRect(-3, 3, 1, 1);
    ctx.fillRect(-1, 2, 1, 1);
    ctx.fillRect(1, 3, 1, 1);
    ctx.fillRect(3, 2, 1, 1);
    ctx.restore();
  }

  function drawMeteor(ctx, m, cam) {
    var x = Math.round(m.x - cam), y = Math.round(m.y);
    ctx.fillStyle = "#0b0716";
    ctx.beginPath();
    ctx.arc(x, y, m.r + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = m.flash > 0 ? "#ffffff" : m.hard ? "#6a738c" : "#8b93a8";
    ctx.beginPath();
    ctx.arc(x, y, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c9d1e3";
    ctx.fillRect(x - 2, y - m.r + 2, 3, 2);
    ctx.fillStyle = "#4a5268";
    ctx.fillRect(x + 1, y + 1, 3, 2);
  }

  function drawSaucer(ctx, s, cam, t) {
    var x = Math.round(s.x - cam), y = Math.round(s.y);
    if (s.beam > 0) {
      ctx.fillStyle = "rgba(79,240,255,0.18)";
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 6);
      ctx.lineTo(x + 6, y + 6);
      ctx.lineTo(x + 22, y + 46);
      ctx.lineTo(x - 22, y + 46);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#0b0716";
    ctx.fillRect(x - 14, y - 4, 28, 10);
    ctx.fillStyle = s.flash > 0 ? "#ffffff" : "#8e98b0";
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
    var x = Math.round(END_X - 28 - cam);
    if (x < -110 || x > 430) return;
    ctx.fillStyle = "#5c6478";
    ctx.beginPath();
    ctx.arc(x + 42, 156, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8b93a8";
    ctx.beginPath();
    ctx.arc(x + 22, 140, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3e4558";
    ctx.beginPath();
    ctx.arc(x + 62, 176, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#141022";
    ctx.fillRect(x + 10, 108, 64, 34);
    ctx.fillStyle = "#ff4fd8";
    ctx.fillRect(x + 8, 104, 68, 4);
    ctx.fillStyle = Math.floor(t * 3) % 2 ? "#ffe9a0" : "#ffd36a";
    ctx.fillRect(x + 14, 112, 16, 12);
    ctx.fillRect(x + 34, 112, 16, 12);
    ctx.fillRect(x + 54, 112, 16, 12);
    ctx.fillStyle = "#fff6d0";
    ctx.fillRect(x + 18, 128, 36, 10);
    ctx.fillStyle = "#2a2030";
    for (var k = 0; k < 6; k++) ctx.fillRect(x + 20 + k * 5, 130, 3, 6);
    ctx.fillStyle = "#f4f7ff";
    ctx.fillRect(x + 16, 100, 3, 3);
    ctx.fillRect(x + 64, 100, 3, 3);
  }

  function drawVov(ctx, b, cam, t) {
    if (!b) return;
    var x = Math.round(b.x - cam), y = Math.round(b.y);
    ctx.save();
    ctx.globalAlpha = b.fade;
    for (var i = 0; i < 14; i++) {
      var sx = x - 22 + (i % 7) * 6 + Math.sin(t * 3 + i) * 5;
      var sy = y + 14 + Math.floor(i / 7) * 8 + Math.cos(t * 2.2 + i) * 4;
      ctx.fillStyle = i % 2 ? "rgba(186,110,255,0.62)" : "rgba(112,52,190,0.5)";
      ctx.fillRect(Math.round(sx), Math.round(sy), 10, 12);
    }
    ctx.fillStyle = Math.random() < 0.4 ? "#ffb0ff" : "#ff7ad9";
    ctx.fillRect(x - 10 + Math.floor(Math.sin(t * 9) * 8), y + 22, 1, 1);
    ctx.fillRect(x + 8, y + 28 + Math.floor(Math.cos(t * 7) * 4), 1, 1);

    ctx.fillStyle = b.flash > 0 ? "#ffffff" : "#6a3aa8";
    ctx.fillRect(x - 13, y + 8, 26, 16);
    ctx.fillStyle = "#8a52d0";
    ctx.fillRect(x - 13, y + 8, 26, 3);
    ctx.fillStyle = "#ff3b5a";
    ctx.fillRect(x - 10, y + 12, 3, 3);
    ctx.fillStyle = "#ffd0f4";
    ctx.fillRect(x - 9, y + 13, 1, 1);
    ctx.fillStyle = "#efe0ff";
    ctx.fillRect(x + 1, y + 12, 2, 5);
    ctx.fillRect(x + 4, y + 12, 2, 5);
    ctx.fillRect(x + 8, y + 12, 2, 5);
    ctx.fillStyle = "#6a3aa8";
    ctx.fillRect(x + 2, y + 13, 1, 1);
    ctx.fillRect(x + 5, y + 14, 1, 2);
    ctx.fillRect(x + 8, y + 12, 2, 1);
    ctx.fillRect(x + 8, y + 16, 2, 1);
    ctx.fillStyle = "#c86bff";
    ctx.beginPath();
    ctx.arc(x - 3, y + 18, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x - 4, y + 17, 1, 1);
    ctx.fillStyle = "#ff4fd8";
    ctx.beginPath();
    ctx.arc(x + 8, y + 19, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(220,230,255,0.28)";
    ctx.beginPath();
    ctx.arc(x, y - 8, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#e8f0ff";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y - 8, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x - 9, y - 20, 5, 2);
    ctx.fillStyle = "#7a2ad0";
    ctx.beginPath();
    ctx.ellipse(x, y - 8, 9, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#14061f";
    ctx.fillRect(x - 1, y - 16, 3, 16);
    ctx.fillStyle = "#f0c8ff";
    ctx.fillRect(x - 5, y - 13, 2, 2);

    if (b.mode === "beam" && b.modeT > 0.7) {
      ctx.strokeStyle = "rgba(255,79,216,0.7)";
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + Math.cos(b.aim) * 160, y - 8 + Math.sin(b.aim) * 160);
      ctx.stroke();
    }
    if (b.mode === "tendril" && b.tendril > 0) {
      ctx.strokeStyle = "rgba(186,120,255,0.85)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 8, y + 10);
      ctx.quadraticCurveTo(x - 40, y + 24, x - 18 - b.tendril * 90, y + 10 + Math.sin(t * 6) * 10);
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
    ctx.fillStyle = "#c5cedd";
    ctx.fillRect(x - 8, y + 10, 16, 18);
    ctx.fillStyle = "#eef3fb";
    ctx.fillRect(x - 7, y + 11, 14, 3);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x - 5, y + 16, 2, 2);
    ctx.fillRect(x + 3, y + 20, 2, 2);
    ctx.fillRect(x - 1, y + 24, 2, 2);
    ctx.fillStyle = "#9ad4ff";
    ctx.fillRect(x - 10, y + 10, 4, 8);
    ctx.fillRect(x + 6, y + 10, 4, 8);
    ctx.fillStyle = "#d9e0ee";
    ctx.fillRect(x - 10, y + 14, 4, 2);
    ctx.fillRect(x + 6, y + 14, 4, 2);
    ctx.fillStyle = "#9ad4ff";
    ctx.fillRect(x - 4, y + 27, 3, 5);
    ctx.fillRect(x + 2, y + 27, 3, 5);
    ctx.fillStyle = "#d9e0ee";
    ctx.fillRect(x - 4, y + 29, 3, 2);
    ctx.fillRect(x + 2, y + 29, 3, 2);
    ctx.fillStyle = "#9ad4ff";
    ctx.fillRect(x - 6, y - 2, 12, 12);
    ctx.fillStyle = "#1a1d28";
    ctx.fillRect(x - 7, y - 10, 14, 9);
    ctx.fillRect(x - 8, y - 4, 3, 12);
    ctx.fillRect(x + 5, y - 3, 3, 8);
    ctx.fillStyle = "#f7fbff";
    ctx.fillRect(x + 1, y - 10, 2, 12);
    ctx.fillStyle = "#16324c";
    ctx.fillRect(x - 4, y + 2, 2, 2);
    ctx.fillRect(x + 2, y + 2, 2, 2);
    ctx.fillStyle = "#6aa8d4";
    ctx.fillRect(x - 2, y + 6, 4, 1);
    if (Math.floor(t * 4) % 2) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x + 9, y + 12, 1, 1);
      ctx.fillRect(x - 8, y + 18, 1, 1);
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
    ctx.fillStyle = "#03020a";
    ctx.fillRect(0, 0, W, H);
    for (i = 0; i < 46; i++) {
      var sx = ((i * 73 - cam * (0.15 + (i % 3) * 0.08)) % 400 + 400) % 400;
      var sy = (i * 47) % 200 + 8;
      ctx.fillStyle = i % 5 === 0 ? "#ffffff" : "#8e98b0";
      ctx.fillRect(Math.floor(sx), sy, 1, 1);
    }
    ctx.fillStyle = "rgba(255,79,216,0.08)";
    ctx.fillRect(0, 0, W, H);

    for (i = 0; i < S7.plats.length; i++) {
      p = S7.plats[i];
      var px = Math.round(p.x - cam);
      if (px < -50 || px > 400) continue;
      ctx.fillStyle = "#7f8fb5";
      ctx.fillRect(px, p.y, p.w, 6);
      ctx.fillStyle = "#eef4ff";
      ctx.fillRect(px, p.y, p.w, 1);
      ctx.fillStyle = "#4ff0ff";
      ctx.fillRect(px + p.w / 2 - 2, p.y + 2, 4, 2);
    }

    for (i = 0; i < S7.picks.length; i++) {
      p = S7.picks[i];
      if (p.got) continue;
      var kx = Math.round(p.x - cam), ky = Math.round(p.y + Math.sin(G.t * 4 + i) * 2);
      ctx.fillStyle = p.kind === "tri" ? "#ff4fd8" : "#6dff5a";
      ctx.fillRect(kx - 4, ky - 4, 8, 8);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(kx - 2, ky - 2, 3, 3);
    }

    for (i = 0; i < S7.meteors.length; i++) {
      m = S7.meteors[i];
      if (m.dead) continue;
      if (m.x < cam - 24 || m.x > cam + 410) continue;
      drawMeteor(ctx, m, cam);
    }
    for (i = 0; i < S7.saucers.length; i++) {
      s = S7.saucers[i];
      if (s.dead) continue;
      if (s.x < cam - 30 || s.x > cam + 420) continue;
      drawSaucer(ctx, s, cam, G.t);
    }
    for (i = 0; i < S7.shots.length; i++) {
      sh = S7.shots[i];
      ctx.fillStyle = sh.tri ? "#ff9ae8" : "#ff4fd8";
      ctx.fillRect(Math.round(sh.x - cam) - 4, Math.round(sh.y) - 1, 8, 2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.round(sh.x - cam) - 1, Math.round(sh.y) - 1, 2, 2);
    }
    for (i = 0; i < S7.eShots.length; i++) {
      sh = S7.eShots[i];
      ctx.fillStyle = "#ff3b3b";
      ctx.fillRect(Math.round(sh.x - cam) - 3, Math.round(sh.y) - 1, 6, 2);
    }
    for (i = 0; i < S7.parts.length; i++) {
      p = S7.parts[i];
      ctx.globalAlpha = Math.max(0, p.life * 3);
      ctx.fillStyle = p.c;
      ctx.fillRect(Math.round(p.x - cam), Math.round(p.y), 2, 2);
    }
    ctx.globalAlpha = 1;

    if (!S7.onBoard) {
      ctx.fillStyle = "#3a3f55";
      ctx.fillRect(Math.round(S7.boardX - cam) - 12, Math.round(S7.boardY), 24, 3);
      ctx.fillStyle = "#ff4fd8";
      ctx.fillRect(Math.round(S7.boardX - cam) - 10, Math.round(S7.boardY), 20, 1);
    }
    drawLounge(ctx, cam, G.t);
    if (S7.cam > END_X - 420) A.text(ctx, "SILVER METEOR", END_X + 14 - cam, 92, "#ffe9a0", 1, "center", "#0b0716");
    if (S7.boss) {
      drawVov(ctx, S7.boss, cam, G.t);
      if (S7.boss.solid) A.text(ctx, "029", S7.boss.x - cam + 5, S7.boss.y + 12, "#f4e8ff", 1, "center", "#0b0716");
    }
    if ((S7.phase === "rescue" || G.state === "clear") && G.state !== "victory") drawMina(ctx, S7.cam + 304 - cam, 124, G.t);

    if (G.state !== "victory" && !P.dead && (S7.inv <= 0 || Math.floor(G.t * 16) % 2 === 0)) {
      drawXabriel(ctx, S7.px - cam, S7.py, S7.face, S7.onBoard, S7.hurt > 0);
    }

    ctx.fillStyle = "rgba(3,2,10,0.65)";
    ctx.fillRect(4, 4, 100, 22);
    A.text(ctx, "XABRIEL", 7, 6, "#ff9ae8", 1, "left", "#0b0716");
    A.text(ctx, "X" + Math.max(0, G.lives), 58, 6, "#ffffff", 1, "left", "#0b0716");
    for (i = 0; i < 10; i++) {
      ctx.fillStyle = "#0b0716";
      ctx.fillRect(7 + i * 9, 16, 8, 7);
      ctx.fillStyle = i < P.hp ? (P.hp <= 3 ? "#ff3b5a" : "#6dff5a") : "#2a2f40";
      ctx.fillRect(8 + i * 9, 17, 6, 5);
    }
    A.text(ctx, String(G.score).padStart(6, "0"), 378, 6, "#ffffff", 1, "right", "#0b0716");
    ctx.fillStyle = "rgba(3,2,10,0.65)";
    ctx.fillRect(118, 4, 150, 22);
    A.text(ctx, "VISOR LASER", 122, 6, "#ff4fd8", 1, "left", "#0b0716");
    A.text(ctx, "TRI X" + S7.tri, 122, 16, S7.tri ? "#ff9ae8" : "#5a6378", 1, "left", "#0b0716");
    A.text(ctx, S7.onBoard ? "BOARD ON" : "REMOUNT!", 200, 16, S7.onBoard ? "#4ff0ff" : "#ffcc33", 1, "left", "#0b0716");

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
      A.text(ctx, "STAGE 7: XABRIEL", 192, 70, "#ffcc33", 2, "center", "#0b0716");
      A.text(ctx, "METEOR STORM", 192, 92, "#ff4fd8", 2, "center", "#0b0716");
      A.text(ctx, "REACH THE SILVER METEOR LOUNGE", 192, 120, "#ffffff", 1, "center", "#0b0716");
      A.text(ctx, A.touch ? "BOARD = TRI-LASER" : "C/K TRI-LASER   X SHOOT", 192, 136, "#8e98b0", 1, "center", "");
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
      drawXabriel(ctx, 150, 108, 1, true, false);
      drawMina(ctx, 230, 100, G.t);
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
    if (G.state === "dead") {
      A.text(ctx, "XABRIEL DOWN", 192, 96, "#ff9ae8", 2, "center", "#0b0716");
    }
    if (G.paused && G.state === "play") {
      ctx.fillStyle = "rgba(3,2,10,0.6)";
      ctx.fillRect(0, 0, W, H);
      A.text(ctx, "PAUSED", 192, 96, "#ffffff", 3, "center", "#0b0716");
    }
    if (G.flash > 0) {
      ctx.fillStyle = "rgba(255,255,255,0.45)";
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
          cam: S7.cam, px: S7.px, py: S7.py, onBoard: S7.onBoard,
          lives: api().G.lives, hp: api().pl.hp, state: api().G.state,
          tri: S7.tri, end: END_X, check: S7.check,
          phase: S7.phase, bossHp: S7.boss ? S7.boss.hp : null,
          bossSolid: S7.boss ? S7.boss.solid : null,
          line: S7.line
        } : null;
      },
      warpEnd: function () {
        if (!S7) return;
        S7.cam = END_X - 320;
        S7.px = S7.cam + 80;
        S7.py = 108;
      },
      warpBoss: function () {
        if (!S7) begin(false);
        api().setState("play");
        startBoss(false);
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
      begin(false);
      if (/[?&]boss=1(?:&|$)/.test(q)) {
        api().setState("play");
        startBoss(false);
      }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

/* 占位场景：2D Canvas 伪 3D 火柴人，实现与真 3D 模块完全相同的接口。
 * 真 3D 模块（js/scene3d/freestyle.js）注册后页面会自动切换过去。
 * 运动学是简化的程序化模型，仅用于让界面在 3D 就绪前可用。 */
(function (SC) {
  'use strict';
  var U = SC.util;
  var DEG = Math.PI / 180;
  var COLORS = { left: '#338ced', right: '#2fbf63', body: '#c9d4df', clay: '#9aa7b4' };

  /* ---------- 关键帧插值 ---------- */
  function keyed(keys, p) {
    for (var i = 0; i < keys.length - 1; i++) {
      var a = keys[i], b = keys[i + 1];
      if (p >= a[0] && p <= b[0]) {
        var k = (p - a[0]) / (b[0] - a[0]);
        k = k * k * (3 - 2 * k);
        return U.lerp(a[1], b[1], k);
      }
    }
    return keys[keys.length - 1][1];
  }
  var ARM_THETA = [[0, 0], [0.2, 25], [0.34, 90], [0.46, 150], [0.56, 185], [1, 360]];
  var ARM_ELBOW = [[0, 178], [0.2, 150], [0.34, 102], [0.46, 150], [0.56, 165]];
  var EXIT = 0.56, UA = 0.3, FA = 0.3;

  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a) || 1; return mul(a, 1 / l); }
  function rollX(p, r) {
    var c = Math.cos(r), s = Math.sin(r);
    return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
  }
  function angleAt(a, b, c) {
    var u = norm(sub(a, b)), v = norm(sub(c, b));
    return Math.acos(U.clamp(dot(u, v), -1, 1)) / DEG;
  }

  /* 单臂（身体坐标系，未转体）。side = +1 右 / -1 左 */
  function arm(p, side) {
    var S = [0.45, -0.04, 0.2 * side];
    var theta, E, H;
    if (p < EXIT) {
      theta = keyed(ARM_THETA, p);
      var elbow = keyed(ARM_ELBOW, p);
      var inward = 0.08 * Math.sin(Math.PI * U.clamp(p / EXIT, 0, 1)); // 拉水时手靠近中线
      var u = [Math.cos(theta * DEG), -Math.sin(theta * DEG), 0];
      var phi = theta + (180 - elbow);
      var f = [Math.cos(phi * DEG), -Math.sin(phi * DEG), 0];
      E = add(S, mul(u, UA));
      H = add(E, mul(f, FA));
      H[2] -= inward * side;
    } else {
      // 空中移臂：手沿低弧线前移，肘用两段 IK 并朝上（高肘）
      var k = (p - EXIT) / (1 - EXIT);
      var ks = k * k * (3 - 2 * k);
      var H0 = [-0.118, 0.11, 0.2 * side], H1 = [1.05, -0.04, 0.2 * side];
      H = add(mul(H0, 1 - ks), mul(H1, ks));
      H[1] += 0.22 * Math.sin(Math.PI * k);
      H[2] += 0.16 * side * Math.sin(Math.PI * k);
      var d = sub(H, S), dl = Math.min(len(d), UA + FA - 1e-4);
      var dir = norm(d);
      var up = [0, 1, 0.25 * side];
      var perp = norm(sub(up, mul(dir, dot(up, dir))));
      var h = Math.sqrt(Math.max(0, UA * UA - (dl / 2) * (dl / 2)));
      E = add(add(S, mul(dir, dl / 2)), mul(perp, h));
      theta = 185 + (360 - 185) * k;
    }
    return { S: S, E: E, H: H, theta: U.wrap(theta, 360) };
  }

  function leg(p, side) {
    var ph = 2 * Math.PI * 3 * p + (side > 0 ? 0 : Math.PI);
    var Hp = [0, -0.1, 0.1 * side];
    var a = 10 * Math.sin(ph);                          // 大腿相对水平的下摆角
    var knee = 180 - 24 * Math.max(0, Math.sin(ph + 0.9));
    var t = [-Math.cos(a * DEG), -Math.sin(a * DEG), 0];
    var K = add(Hp, mul(t, 0.42));
    var sa = a - (180 - knee);
    var F = add(K, mul([-Math.cos(sa * DEG), -Math.sin(sa * DEG), 0], 0.42));
    return { H: Hp, K: K, F: F, knee: knee };
  }

  /* 完整姿态（世界坐标，原点在髋，x 向前，z 向右，y 向上，水面 y=0） */
  function pose(p) {
    var rollDeg = 38 * Math.cos(2 * Math.PI * (p - 0.15));
    var breath = Math.exp(-Math.pow((p - 0.62) / 0.08, 2));      // 0.62 附近向右转头
    var headYaw = 55 * breath;
    var r = rollDeg * DEG, rh = r * 0.5;
    var R = arm(p, 1), L = arm(U.wrap(p + 0.5, 1), -1);
    var lr = leg(p, 1), ll = leg(p, -1);
    function up(pt) { var q = rollX(pt, r); q[1] += 0.02; return q; }
    function low(pt) { return rollX(pt, rh); }
    var out = {
      roll: rollDeg, headYaw: headYaw,
      neck: up([0.58, -0.02, 0]), head: up([0.74, 0.0, 0]),
      face: rollX([0.74, -0.1, 0], r - headYaw * DEG),
      shoulders: [up(L.S), up(R.S)], hips: [low(ll.H), low(lr.H)],
      arms: {
        right: { S: up(R.S), E: up(R.E), H: up(R.H), shoulder: R.theta, elbow: angleAt(R.S, R.E, R.H) },
        left: { S: up(L.S), E: up(L.E), H: up(L.H), shoulder: L.theta, elbow: angleAt(L.S, L.E, L.H) }
      },
      legs: {
        right: { H: low(lr.H), K: low(lr.K), F: low(lr.F), knee: lr.knee },
        left: { H: low(ll.H), K: low(ll.K), F: low(ll.F), knee: ll.knee }
      }
    };
    return out;
  }

  /* ---------- 投影 ---------- */
  var VIEW_CAM = {
    side: { yaw: 0, pitch: 12 },
    under: { yaw: 18, pitch: -55 },
    front: { yaw: -90, pitch: 10 },
    top: { yaw: 0, pitch: 88 },
    free: null
  };
  function project(P, cam) {
    var ps = cam.yaw * DEG, pt = cam.pitch * DEG;
    var x = P[0] - 0.25, y = P[1], z = P[2];
    var x1 = x * Math.cos(ps) + z * Math.sin(ps);
    var z1 = -x * Math.sin(ps) + z * Math.cos(ps);
    var y2 = y * Math.cos(pt) - z1 * Math.sin(pt);
    var d = y * Math.sin(pt) + z1 * Math.cos(pt);
    return [x1, y2, d];
  }

  function PlaceholderScene(container, opts) {
    this.duration = (opts && opts.duration) || 1.4;
    this.phases = null; // 使用数据文件中的默认时间
    this.view = 'side';
    this.display = 'full';
    this.freeCam = { yaw: 30, pitch: 20 };
    this.zoom = 1;
    this.t = 0;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'placeholder-canvas';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');
    this._bindDrag();
    this.resize(container.clientWidth, container.clientHeight);
  }

  PlaceholderScene.prototype._bindDrag = function () {
    var self = this, last = null;
    this.canvas.addEventListener('pointerdown', function (e) {
      last = [e.clientX, e.clientY];
      self.canvas.setPointerCapture(e.pointerId);
      if (self.view !== 'free') { self.freeCam = Object.assign({}, VIEW_CAM[self.view]); self.view = 'free'; SC.emit('view-changed', 'free'); }
    });
    this.canvas.addEventListener('pointermove', function (e) {
      if (!last) return;
      self.freeCam.yaw += (e.clientX - last[0]) * 0.4;
      self.freeCam.pitch = U.clamp(self.freeCam.pitch + (e.clientY - last[1]) * 0.4, -89, 89);
      last = [e.clientX, e.clientY];
      self.render();
    });
    this.canvas.addEventListener('pointerup', function () { last = null; });
    this.canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      self.zoom = U.clamp(self.zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.5, 3);
      self.render();
    }, { passive: false });
  };

  PlaceholderScene.prototype.resize = function (w, h) {
    var dpr = window.devicePixelRatio || 1;
    this.w = Math.max(1, w); this.h = Math.max(1, h);
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.canvas.style.width = this.w + 'px'; this.canvas.style.height = this.h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.render();
  };
  PlaceholderScene.prototype.setTime = function (t) { this.t = t; this.render(); };
  PlaceholderScene.prototype.setView = function (v) { this.view = v; if (v === 'free') this.freeCam = { yaw: 30, pitch: 20 }; this.render(); };
  PlaceholderScene.prototype.setDisplay = function (d) { this.display = d; this.render(); };
  PlaceholderScene.prototype.dispose = function () { this.canvas.remove(); };

  PlaceholderScene.prototype.getMetrics = function (t) {
    var P = pose(U.wrap(t, this.duration) / this.duration);
    function xz(v) { return [v[0], v[2]]; }
    function xy(v) { return [v[0], v[1]]; }
    return {
      bodyRoll: P.roll,
      headYaw: P.headYaw,
      arms: {
        left: { shoulder: P.arms.left.shoulder, elbow: P.arms.left.elbow, handDepth: -P.arms.left.H[1] },
        right: { shoulder: P.arms.right.shoulder, elbow: P.arms.right.elbow, handDepth: -P.arms.right.H[1] }
      },
      legs: {
        left: { knee: P.legs.left.knee, footDepth: -P.legs.left.F[1] },
        right: { knee: P.legs.right.knee, footDepth: -P.legs.right.F[1] }
      },
      top: {
        head: xz(P.head), leftHand: xz(P.arms.left.H), rightHand: xz(P.arms.right.H),
        leftFoot: xz(P.legs.left.F), rightFoot: xz(P.legs.right.F),
        leftShoulder: xz(P.arms.left.S), rightShoulder: xz(P.arms.right.S),
        leftHip: xz(P.legs.left.H), rightHip: xz(P.legs.right.H)
      },
      side: { leftHand: xy(P.arms.left.H), rightHand: xy(P.arms.right.H) }
    };
  };

  PlaceholderScene.prototype.render = function () {
    var ctx = this.ctx, w = this.w, h = this.h;
    var cam = this.view === 'free' ? this.freeCam : VIEW_CAM[this.view];
    var p = U.wrap(this.t, this.duration) / this.duration;
    var P = pose(p);
    var scale = Math.min(w / 2.9, h / 1.7) * this.zoom;
    var cx = w / 2, cy = h / 2;
    var showWater = this.display === 'full';
    var clay = this.display === 'clay';
    var camAbove = cam.pitch >= 0;

    function sp(v) { var q = project(v, cam); return [cx + q[0] * scale, cy - q[1] * scale, q[2]]; }

    // 背景：水面以上偏亮，水下偏蓝
    var g = ctx.createLinearGradient(0, 0, 0, h);
    if (showWater) { g.addColorStop(0, '#16324a'); g.addColorStop(1, '#0a1b2b'); }
    else { g.addColorStop(0, '#1a2430'); g.addColorStop(1, '#121a23'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    var segs = [];
    function seg(a, b, width, color) { segs.push({ a: a, b: b, w: width, c: clay ? COLORS.clay : color, y: (a[1] + b[1]) / 2 }); }
    var A = P.arms, Lg = P.legs, bodyC = clay ? COLORS.clay : COLORS.body;
    var shMid = mul(add(P.shoulders[0], P.shoulders[1]), 0.5), hipMid = mul(add(P.hips[0], P.hips[1]), 0.5);
    seg(hipMid, shMid, 0.2, bodyC);
    seg(P.shoulders[0], P.shoulders[1], 0.09, bodyC);
    seg(P.hips[0], P.hips[1], 0.12, bodyC);
    seg(shMid, P.neck, 0.08, bodyC);
    ['left', 'right'].forEach(function (s) {
      seg(A[s].S, A[s].E, 0.075, COLORS[s]); seg(A[s].E, A[s].H, 0.065, COLORS[s]);
      seg(Lg[s].H, Lg[s].K, 0.1, COLORS[s]); seg(Lg[s].K, Lg[s].F, 0.075, COLORS[s]);
    });

    function drawSeg(s) {
      var a = sp(s.a), b = sp(s.b);
      ctx.strokeStyle = s.c; ctx.lineWidth = Math.max(2, s.w * scale); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    function drawHead() {
      var c = sp(P.head), f = sp(P.face);
      ctx.fillStyle = bodyC; ctx.beginPath(); ctx.arc(c[0], c[1], 0.1 * scale, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4fd1c5'; ctx.beginPath(); ctx.arc(f[0], f[1], 0.03 * scale, 0, Math.PI * 2); ctx.fill(); // 泳镜方向
    }
    function drawWater() {
      var X0 = -1.8, X1 = 2.2, Z0 = -1.1, Z1 = 1.1;
      var q = [[X0, 0, Z0], [X1, 0, Z0], [X1, 0, Z1], [X0, 0, Z1]].map(sp);
      ctx.fillStyle = camAbove ? 'rgba(56,160,230,0.28)' : 'rgba(120,200,255,0.18)';
      ctx.beginPath(); q.forEach(function (v, i) { i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1]); }); ctx.closePath(); ctx.fill();
      // 泳道浮标和随时间移动的刻度，表现前进
      var off = (this.t * 1.6) % 0.4;
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1;
      [Z0, Z1].forEach(function (z) {
        var a = sp([X0, 0, z]), b = sp([X1, 0, z]);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (var x = X1 - off; x > X0; x -= 0.4) {
        [Z0, Z1].forEach(function (z) { var v = sp([x, 0, z]); ctx.fillRect(v[0] - 2, v[1] - 2, 4, 4); });
      }
    }

    var below = segs.filter(function (s) { return s.y < 0; });
    var above = segs.filter(function (s) { return s.y >= 0; });
    function byDepth(a, b) { return sp(a.a)[2] + sp(a.b)[2] - sp(b.a)[2] - sp(b.b)[2]; }
    below.sort(byDepth); above.sort(byDepth);
    var first = camAbove ? below : above, second = camAbove ? above : below;
    first.forEach(drawSeg);
    if (showWater) drawWater.call(this);
    second.forEach(drawSeg);
    drawHead();
  };

  SC.registerScene('__placeholder', {
    create: function (container, opts) { return new PlaceholderScene(container, opts); }
  });
})(window.SwimCoach);

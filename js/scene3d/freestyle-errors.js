/* 自由泳常见错误的 3D 演示：在正确动作（freestyle.js 的 poseAt）之上改写姿态。
 * 内容依据 freestyle-common-errors.md。正确动作的关键帧不改动，这里只提供"错误版本"，
 * 通过 sceneApi.setVariant(variant) 切换，setVariant(null) 回到正确动作。
 *
 * variant = {
 *   id, pose(P, p, H) → P      // P 是正确姿态（右臂周期比例 p），H = { ARM_KEYS, cyclic, bump, TAU }
 *   shoulderBackLimit          // 可选：放开"上臂不越过肩线"的保护（只用于别肩）
 *   refTrail: ['right']        // 可选：同时画出正确动作的手部轨迹（绿色）
 *   focus                      // 最能看出问题的周期比例
 *   metric: { label, unit, ok(v), std, measure(sample) }  // 关键数值；sample(p) 返回该帧的 getMetrics
 * }
 */
(function () {
  'use strict';
  var TAU = Math.PI * 2;

  // ---------- helpers ----------
  function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function dist(p, a) { return ((p - a) % 1 + 1.5) % 1 - 0.5; } // signed periodic distance p - a
  // 1 inside [a, b] (periodic), smooth ramps of width f outside
  function win(p, a, b, f) {
    var len = ((b - a) % 1 + 1) % 1, d = ((p - a) % 1 + 1) % 1;
    if (d <= len) return 1;
    var after = d - len, before = 1 - d;
    return Math.max(smooth(1 - after / f), smooth(1 - before / f));
  }
  function lerpArr(a, b, w) { return a.map(function (v, i) { return v + (b[i] - v) * w; }); }
  function mixArm(a, b, w) {
    if (w <= 0) return a;
    return { E: lerpArr(a.E, b.E, w), F: lerpArr(a.F, b.F, w), P: lerpArr(a.P, b.P, w), wr: a.wr + (b.wr - a.wr) * w, a: 0, el: 0 };
  }
  // copy of the correct arm keys with the rows in [lo, hi] replaced by `rows`
  function withKeys(base, lo, hi, rows) {
    var out = base.filter(function (r) { return r[0] < lo || r[0] > hi; }).concat(rows);
    out.sort(function (x, y) { return x[0] - y[0]; });
    // keep the cycle closed (last row = first row at p = 1)
    var first = out[0], last = out[out.length - 1];
    if (first[0] === 0 && last[0] === 1) out[out.length - 1] = [1].concat(first.slice(1));
    return out;
  }
  function armAt(keys, q, H) {
    var c = function (i) { return H.cyclic(keys, i, q); };
    return { E: [c(1), c(2), c(3)], F: [c(4), c(5), c(6)], P: [c(7), c(8), c(9)], wr: c(10), a: 0, el: 0 };
  }
  // replace both arms by a modified key table inside a window of the arm's own phase
  function armsVariant(P, p, H, keys, a, b, f) {
    var L = (p + 0.5) % 1;
    P.right = mixArm(P.right, armAt(keys, p, H), win(p, a, b, f));
    P.left = mixArm(P.left, armAt(keys, L, H), win(L, a, b, f));
    return P;
  }
  var cache = {};
  function keysOnce(id, make, H) { return cache[id] || (cache[id] = make(H.ARM_KEYS)); }

  // ---------- measuring helpers (use getMetrics fields) ----------
  function range(n, f) { var out = []; for (var i = 0; i < n; i++) out.push(f(i / n)); return out; }
  function maxOf(a) { return Math.max.apply(null, a); }
  function minOf(a) { return Math.min.apply(null, a); }
  function v3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function elev(v) { return Math.atan2(v[1], Math.hypot(v[0], v[2])) * 180 / Math.PI; }
  function headLift(m) {
    var J = m.joints, hip = [(J.rightHip[0] + J.leftHip[0]) / 2, (J.rightHip[1] + J.leftHip[1]) / 2, (J.rightHip[2] + J.leftHip[2]) / 2];
    return elev(v3(J.head, J.neck)) - elev(v3(J.neck, hip));
  }
  // right fingertip crossing the surface: dir -1 = entering, +1 = leaving
  function crossing(sample, dir, from, to) {
    var prev = null;
    for (var i = 0; i <= 120; i++) {
      var p = from + (to - from) * i / 120, m = sample(((p % 1) + 1) % 1), y = m.joints.rightTip[1];
      if (prev && (dir < 0 ? (prev.y > 0 && y <= 0) : (prev.y <= 0 && y > 0))) return m;
      prev = { y: y };
    }
    return null;
  }

  // ---------- the eight errors ----------
  var E = {};

  // 3. 划水时转体不足 — shoulders stay flat (peak ~16° instead of 46°)
  E['low-rotation'] = {
    focus: 0.17,
    // with flat shoulders the hand can only clear the water by levering the upper arm back past the shoulder line
    shoulderBackLimit: -0.7,
    pose: function (P) {
      var k = 0.34, roll0 = P.hipRoll + P.torsoRoll;
      P.hipRoll *= k; P.torsoRoll *= k;
      // the head still turns to breathe by the same absolute amount, so the neck has to twist more
      P.headRel += (roll0 - (P.hipRoll + P.torsoRoll)) * P.breath;
      return P;
    },
    metric: {
      label: '肩部最大转动角度', unit: '°', std: '标准约 35°–45°，不低于 35°（本模型 46°）',
      ok: function (v) { return v >= 35; },
      measure: function (sample) { return maxOf(range(70, function (p) { return Math.abs(sample(p).bodyRoll); })); }
    }
  };

  // 3b. 扭身转体 — rotation by twisting and folding instead of rolling as one piece: the hips lag behind the
  //     shoulders (waist twists), the waist folds and the hips push up at each roll, and while breathing the
  //     head over-turns until the face points back toward the feet
  E['twist-rotation'] = {
    focus: 0.49,
    shoulderBackLimit: { left: -0.34, right: 0 },  // small roll to the non-breathing side lets that recovering arm swing behind the shoulder line (mild 别肩)
    // combined with rotating too early: the roll toward the breath (and the breath) starts together with the
    // breathing-side arm's catch, ~0.07 cycle early; the arms keep their normal timing
    pose: function (P, p, H) {
      var base0 = window.SwimCoach3D && window.SwimCoach3D.poseAt;
      p = (p + 0.07) % 1;
      if (base0) { var B = base0(p); P.hipRoll = B.hipRoll; P.torsoRoll = B.torsoRoll; P.breath = B.breath; P.headRel = B.headRel; }
      // asymmetric: roll toward the non-breathing side is small; on the breathing side (roll < 0) the swimmer
      // twists: shoulders over-turn, hips lag behind, waist folds and hips push up
      var base = window.SwimCoach3D && window.SwimCoach3D.poseAt;
      var roll0 = P.hipRoll + P.torsoRoll;
      var half = function (x) { return x > 0 ? x * 0.5 : x; };   // under-rotate to the non-breathing side
      var w = smooth(Math.max(0, -roll0) / 0.35);                 // 0 = non-breathing half, 1 = breathing half
      var hip = half(P.hipRoll), sh = half(roll0);
      if (base) {
        var late = base(((p - 0.11) % 1 + 1) % 1);
        hip = hip + (half(late.hipRoll) * 0.9 - hip) * w;
      }
      sh = sh + (roll0 * 1.08 - sh) * w;
      P.hipRoll = hip; P.torsoRoll = sh - hip;
      // power comes from the hips: when rolling to breathe the hips are thrown out to the side (and a little up);
      // the body bends into a sideways V with the hips at the apex: upper body and legs both leave the long axis
      var k = smooth(Math.max(0, -roll0) / 0.75);
      P.pitch -= 0.07 + 0.05 * k;                                  // legs sink the whole stroke, more when twisting to breathe
      P.bob += -0.05 + 0.005 * k;                                  // keep the head at its normal height
      var yaw = -0.21 * k, abd = -0.42 * k;                         // upper body angled one way, legs swung back the other way
      P.yaw = (P.yaw || 0) + yaw;
      P.shiftZ = (P.shiftZ || 0) - 0.19 * k;                       // hips out to the side away from the breath
      P.rightLeg = { hip: P.rightLeg.hip + 0.34 * k, knee: P.rightLeg.knee + 0.10 * k, ankle: P.rightLeg.ankle, abd: abd };
      P.leftLeg = { hip: P.leftLeg.hip + 0.34 * k, knee: P.leftLeg.knee + 0.10 * k, ankle: P.leftLeg.ankle, abd: abd };
      // breathing: head turns a bit too far, face partly toward the feet; after the breath the head stays turned
      // with the body and only comes back as the body rolls back (head and body return together)
      var b = P.breath;
      if (p > 0.56) b = Math.max(b, smooth(Math.max(0, -roll0) / 0.80));
      P.headRel = -0.84 * b - 0.25 * roll0 * (1 - b);
      P.headPitch = -0.08 + 0.30 * b;
      P.headOrder = 'YXZ';                     // nod about the turned head's own axis, so the face swings toward the feet
      return P;
    },
    metric: {
      label: '换气时脸朝后（朝脚的方向）的角度', unit: '°', std: '标准：脸朝侧面（≈ 0°），不朝后',
      ok: function (v) { return v < 15; },
      measure: function (sample) {
        return maxOf(range(30, function (u) {
          var J = sample(0.41 + 0.2 * u).joints, f = v3(J.face, J.head);
          return Math.asin(-f[0] / Math.hypot(f[0], f[1], f[2])) * 180 / Math.PI;
        }));
      }
    }
  };

  // 1. 抬头换气 — head lifts forward/up instead of turning with the body; hips and legs drop
  E['head-lift'] = {
    focus: 0.60,
    pose: function (P, p, H) {
      var b = P.breath;
      P.headPitch = -0.08 - 0.70 * b;          // head ≈ 30° above the spine line at the peak
      P.headRel *= 1 - 0.45 * b;                 // less turning, more lifting
      var sink = H.bump(p, 0.62, 0.22);          // chest comes up and the legs drop with the lift
      P.pitch -= 0.17 * sink;                    // tilt about the hips: chest up, legs down
      P.bob -= 0.03 * sink;
      // the chest tilt would lift the front (left) hand out of the water; keep it in, pushed down a little
      var w = win((p + 0.5) % 1, 0.0, 0.2, 0.08) * sink, Lf = P.left;
      P.left = { E: [Lf.E[0], Lf.E[1], Lf.E[2] + 0.12 * w], F: [Lf.F[0], Lf.F[1], Lf.F[2] + 0.30 * w], P: Lf.P, wr: Lf.wr, a: 0, el: 0 };
      return P;
    },
    metric: {
      label: '换气时头与脊柱轴线的夹角', unit: '°', std: '标准 ≈ 0°–10°（头顺着身体转，不抬）',
      ok: function (v) { return v <= 10; },
      measure: function (sample) { return maxOf(range(40, function (u) { return headLift(sample(0.5 + u * 0.2)); })); }
    }
  };

  function frontTiming() {
    var ft = window.SwimCoach3D && window.SwimCoach3D.freestyleTiming;
    return (ft && ft.byId && ft.byId.front) || null;
  }

  // 5. 腿下沉 / 下半身沉 — front-quadrant (前交叉) timing, body slopes down from head to feet, subtle swayback,
  //    reduced body roll, knee-driven "bicycle" kick that pauses while breathing, plus a very early head-lift breath
  E['sinking-legs'] = {
    focus: 0.624,                                 // front.timeOf(0.36): right arm mid-pull, left arm still extended in front
    // with reduced body roll the recovering arm clears the water by levering slightly back past the shoulder line
    shoulderBackLimit: -0.7,
    pose: function (P, p, H) {
      var front = frontTiming();
      if (front) P = front.pose(P, p, H);
      var qr = front ? front.phaseOf(p) : p;
      var ql = front ? front.phaseOf(p + 0.5) : (p + 0.5) % 1;
      var breathT = front ? front.timeOf(0.36) : 0.36;
      var breathW = front ? 0.10 : 0.15;
      var pauseT = front ? front.timeOf(0.40) : 0.40;
      var pauseW = front ? 0.10 : 0.14;
      var rk = 0.604;                             // reduced body roll (peak ≈ 28° instead of 46°)
      P.hipRoll *= rk; P.torsoRoll *= rk;
      P.pitch -= 0.30;                            // ≈ 17° extra tilt about the hips…
      P.bob -= 0.22;                              // …and the whole body drops so the head stays at about the same height
      var b = H.bump(p, breathT, breathW);        // breathe very early: peaks mid-pull while the other arm stays extended
      P.breath = b;
      P.torsoPitch = -0.07 - 0.04 * b;            // subtle swayback (塌腰) so the chest and head sit higher over sunken hips
      P.headPitch = -0.08 - 0.35 * b;             // mild head-lift during the early breath (≈ half of head-lift)
      P.headRel = -0.85 * b - 0.25 * (P.hipRoll + P.torsoRoll) * (1 - b); // more neck turn to compensate for early, flat body
      P.pitch -= 0.08 * b;                        // chest rises slightly as the head lifts while breathing
      // keep both extending front hands in the water rather than floating up with the extra pitch and swayback
      var keepIn = function (arm, q) {
        var w = win(q, 0.0, 0.16, 0.08);
        return {
          E: [arm.E[0], arm.E[1], arm.E[2] + (0.11 + 0.06 * b) * w],
          F: [arm.F[0], arm.F[1], arm.F[2] + (0.34 + 0.18 * b) * w],
          P: arm.P, wr: arm.wr, a: 0, el: 0
        };
      };
      P.right = keepIn(P.right, qr);
      P.left = keepIn(P.left, ql);
      var pause = 1 - 0.7 * H.bump(p, pauseT, pauseW);
      [['rightLeg', 0], ['leftLeg', Math.PI]].forEach(function (L) {
        var ph = TAU * 3 * p + L[1];
        var k = 0.5 - 0.5 * Math.sin(ph + 0.7);
        P[L[0]] = {
          hip: (0.10 + 0.10 * Math.sin(ph)) * pause + 0.10 * (1 - pause),
          knee: (0.25 + 1.05 * k * k) * pause + 0.45 * (1 - pause),   // up to ≈ 75° knee bend
          ankle: 0.05 + 0.06 * Math.sin(ph - 0.9)                       // stiffer ankle
        };
      });
      return P;
    },
    metric: {
      label: '身体倾角（头到脚连线与水面，正 = 脚比头低）', unit: '°', std: '标准 ≈ 0°–5°（接近水平）',
      ok: function (v) { return v <= 5; },
      measure: function (sample) {
        return maxOf(range(70, function (p) {
          var J = sample(p).joints, toe = [(J.rightToe[0] + J.leftToe[0]) / 2, (J.rightToe[1] + J.leftToe[1]) / 2];
          return Math.atan2(J.head[1] - toe[1], J.head[0] - toe[0]) * 180 / Math.PI;
        }));
      }
    }
  };
  // 正确示范同样用前交叉节奏（不带 timing.js 的 __scale，与错误动作保持同一周期方便对比）
  var frontCorrect = null;
  Object.defineProperty(E['sinking-legs'], 'correctVariant', {
    enumerable: true,
    get: function () {
      var front = frontTiming();
      if (!front) return null;
      if (!frontCorrect || frontCorrect.pose !== front.pose) {
        frontCorrect = { id: front.id, isTiming: true, pose: front.pose, timeOf: front.timeOf, phaseOf: front.phaseOf };
      }
      return frontCorrect;
    }
  });

  // 2. 手往前移时别肩 — same motion as 转体不足 (the shoulders stay flat, so the recovering upper arm is
  //    levered back past the line of the shoulders); the key number is how far the upper arm goes behind that line
  function upperArmBehind(m, side) {
    var J = m.joints, rs = J.rightShoulder, ls = J.leftShoulder, sh = side === 'left' ? ls : rs;
    var el = side === 'left' ? J.leftElbow : J.rightElbow;
    var hip = [(J.rightHip[0] + J.leftHip[0]) / 2, (J.rightHip[1] + J.leftHip[1]) / 2, (J.rightHip[2] + J.leftHip[2]) / 2];
    var line = v3(rs, ls), axis = v3(J.neck, hip);
    // normal of the shoulder-line / spine plane, pointing out of the swimmer's back (upward when lying flat)
    var n = [axis[1] * line[2] - axis[2] * line[1], axis[2] * line[0] - axis[0] * line[2], axis[0] * line[1] - axis[1] * line[0]];
    var nl = Math.hypot(n[0], n[1], n[2]); if (n[1] < 0) nl = -nl;
    var u = v3(el, sh), ul = Math.hypot(u[0], u[1], u[2]), al = Math.hypot(axis[0], axis[1], axis[2]);
    var fwd = (u[0] * axis[0] + u[1] * axis[1] + u[2] * axis[2]) / (ul * al);
    if (fwd > 0) return null; // elbow already ahead of the shoulder: lifting the arm above the back is normal flexion there
    // seen along the body (front view): angle of the upper arm above the line of the shoulders, toward the back
    var ln = Math.hypot(line[0], line[1], line[2]), out = side === 'left' ? -1 : 1;
    var back = (u[0] * n[0] + u[1] * n[1] + u[2] * n[2]) / nl, lat = out * (u[0] * line[0] + u[1] * line[1] + u[2] * line[2]) / ln;
    return Math.atan2(back, lat) * 180 / Math.PI;
  }
  E['shoulder-strain'] = {
    focus: 0.72,
    shoulderBackLimit: -0.7,
    pose: function (P, p, H) { return E['low-rotation'].pose(P, p, H); },
    metric: {
      label: '移臂时大臂越过两肩连线向后的角度', unit: '°', std: '标准 0°（大臂不过肩线，靠转体把肩带出水面）',
      ok: function (v) { return v < 1; },
      measure: function (sample) {
        return maxOf(range(60, function (u) { var v = upperArmBehind(sample(0.58 + 0.35 * u), 'right'); return v === null ? -90 : v; }));
      }
    }
  };

  // 6. 入水交叉过中线 — hand lands across the head's midline; hips swing the other way (snaking)
  E['cross-over'] = {
    focus: 0.99,
    refTrail: ['right'],
    pose: function (P, p, H) {
      var keys = keysOnce('cross-over', function (K) {
        return withKeys(K, 0.0, 0.10, [
          [0.00,   0.00,  0.26, -0.08,  -0.62,  0.78,  0.12,   0.0,  0.0,  1.0,  0.30],
          [0.08,  -0.02,  0.30,  0.00,  -0.32,  0.95,  0.10,   0.0,  0.0,  1.0,  0.05]
        ]).filter(function (r) { return !(r[0] > 0.80 && r[0] < 1); }).concat([
          [0.88,   0.06,  0.21, -0.25,  -0.55,  0.82, -0.05,   0.3,  0.0,  1.0,  0.05],
          [0.95,   0.02,  0.26, -0.15,  -0.65,  0.76,  0.05,   0.2,  0.0,  1.0,  0.25]
        ]).sort(function (a, b) { return a[0] - b[0]; });
      }, H);
      var L = (p + 0.5) % 1;
      P.right = mixArm(P.right, armAt(keys, p, H), win(p, 0.85, 0.12, 0.06));
      P.left = mixArm(P.left, armAt(keys, L, H), win(L, 0.85, 0.12, 0.06));
      // whole body snakes: head follows the crossing hand, legs swing the other way
      P.yaw = 0.075 * Math.cos(TAU * (p - 0.02));
      return P;
    },
    metric: {
      label: '入水点离身体中线', unit: 'cm', std: '标准：在同侧肩的延长线上（约 +20 cm，正 = 同侧）',
      ok: function (v) { return v >= 12; },
      measure: function (sample) {
        var m = crossing(sample, -1, 0.75, 1.10); if (!m) return NaN;
        var J = m.joints, hip = [(J.rightHip[0] + J.leftHip[0]) / 2, (J.rightHip[2] + J.leftHip[2]) / 2];
        // signed distance of the fingertip from the hip→head line in the top view (+ = swimmer's right)
        var dx = J.head[0] - hip[0], dz = J.head[2] - hip[1], n = Math.hypot(dx, dz);
        var tx = J.rightTip[0] - hip[0], tz = J.rightTip[2] - hip[1];
        return 100 * (dx * tz - dz * tx) / n;
      }
    }
  };

  // 7. 入水后压水 — straight arm pushes down right after entry (no forward extension); chest pops up, most obvious while breathing
  E['press-down'] = {
    focus: 0.60,
    refTrail: ['left', 'right'],
    pose: function (P, p, H) {
      var keys = keysOnce('press-down', function (K) {
        // bent-arm entry: the arm never spears forward, it enters bent close to the head and keeps pressing down
        var K2 = withKeys(K, 0.93, 0.99, [
          [0.95,  0.07,  0.21, -0.13,  -0.17,  0.88,  0.30,   0.2,  0.0,  1.0,  0.18]  // hand reaching down early, elbow bent
        ]);
        return withKeys(K2, 0.0, 0.28, [
          //  p     Eout   Efwd   Edown   Fout   Ffwd   Fdown   Pout  Pfwd  Pdown   wr
          [0.00,  0.09,  0.24, -0.06,  -0.27,  0.82,  0.44,   0.1,  0.0,  1.0,  0.12], // enters with a bent arm (≈ 120°), close in front of the head
          [0.04,  0.10,  0.27,  0.00,  -0.36,  0.74,  0.56,   0.0,  0.0,  1.0,  0.05], // arm not extended: elbow bends and flares out right after entry
          [0.09,  0.125, 0.26,  0.05,  -0.55,  0.50,  0.67,   0.0, -0.1,  1.0,  0.00], // elbow out to the side, forearm angled in, pressing down
          [0.15,  0.13,  0.21,  0.10,  -0.55,  0.20,  0.81,   0.0, -0.3,  1.0,  0.00], // forearm pushing down and in toward the midline
          [0.18,  0.115, 0.19,  0.10,  -0.38,  0.05,  0.92,   0.0, -0.75, 0.5,  0.03],
          [0.21,  0.10,  0.17,  0.11,  -0.22, -0.11,  0.96,   0.0, -1.00, 0.00, 0.06], // only now turns back: = correct pose at 0.30 (elbow stays bent), then rejoins the pull
          [0.25,  0.12,  0.11,  0.14,  -0.29, -0.27,  0.92,   0.0, -1.00, 0.00, 0.05]  // (tangent only: = correct pose at ≈0.333)
        ]);
      }, H);
      // error keys on [0.93, 0.20]; after that the normal pull runs from its 0.27 pose, starting 0.07 ahead and
      // easing back onto the normal timing by 0.45 (keeps the hand speed even from the press into the pull)
      var base = window.SwimCoach3D && window.SwimCoach3D.poseAt;
      var arm = function (cur, q) {
        var err = mixArm(cur, armAt(keys, q, H), win(q, 0.93, 0.21, 0.07));
        if (q > 0.18 && q < 0.62 && base) {
          var pull = base(q + 0.09 * (1 - smooth((q - 0.21) / 0.41))).right;
          return mixArm(err, pull, smooth((q - 0.18) / 0.06));   // cross-fade 0.18–0.24 so the hand doesn't kink at the switch
        }
        return err;
      };
      P.right = arm(P.right, p); P.left = arm(P.left, (p + 0.5) % 1);
      // the press lifts the chest/head and drops the legs; while breathing it props the head up
      // only the front (left) arm's press during the breath props the head up; ease in and out slowly
      var L = (p + 0.5) % 1, press = win(L, 0.08, 0.18, 0.14);
      P.pitch -= 0.05 * press;
      P.headPitch = -0.08 - 0.22 * P.breath;
      return P;
    },
    metric: {
      label: '伸展段手臂向下的角度', unit: '°', std: '标准 ≤ 20°（入水后先向前伸，接近水平）',
      ok: function (v) { return v <= 20; },
      measure: function (sample) {
        // shoulder → fingertip, below the horizontal, at the end of the glide (just before the catch)
        var J = sample(0.13).joints, d = v3(J.rightTip, J.rightShoulder);
        return -elev(d);
      }
    }
  };

  // 4. 拖肘 — elbow drops and leads back; forearm stays slanted pushing down instead of standing vertical
  E['dropped-elbow'] = {
    focus: 0.27,
    refTrail: ['right'],
    pose: function (P, p, H) {
      var keys = keysOnce('dropped-elbow', function (K) {
        return withKeys(K, 0.14, 0.52, [
          //  p     Eout   Efwd   Edown   Fout   Ffwd   Fdown   Pout  Pfwd  Pdown   wr
          [0.16,  0.043, 0.287, 0.017,  0.017, 0.89,  0.37,   0.0, -0.51, 0.88, 0.16], // = correct pose at 0.16: the catch starts normally
          [0.21,  0.04,  0.21,  0.16,  -0.20,  0.84,  0.42,   0.0, -0.40, 1.0,  0.05], // elbow starts to sink below the forearm (forearm angled slightly in, so the elbow plane turns smoothly)
          [0.26,  0.04,  0.12,  0.28,  -0.10,  0.92,  0.40,   0.0, -0.4,  1.0,  0.00], // elbow drops toward the floor, forearm still pointing forward
          [0.32,  0.06, -0.02,  0.30,  -0.05,  0.78,  0.62,   0.0, -0.6,  0.8,  0.00], // elbow leads back, hand slides
          [0.38,  0.09, -0.12,  0.24,  -0.15,  0.30,  0.95,   0.0, -1.0,  0.3,  0.00], // forearm only gets vertical when the pull is half over
          [0.44,  0.10, -0.20,  0.17,  -0.18, -0.45,  0.82,   0.0, -1.0, -0.15, 0.00], // hand hurries to catch up
          [0.50,  0.10, -0.26,  0.10,  -0.02, -0.93,  0.32,   0.25, -0.73, -0.57, -0.02] // = correct pose at 0.50: rejoins the push
        ]);
      }, H);
      return armsVariant(P, p, H, keys, 0.15, 0.50, 0.06);
    },
    metric: {
      label: '抱水完成时前臂与竖直方向的夹角', unit: '°', std: '标准 ≤ 20°（前臂早早立起来朝后）',
      ok: function (v) { return v <= 20; },
      measure: function (sample) {
        var J = sample(0.27).joints, f = v3(J.rightWrist, J.rightElbow);
        return Math.acos(Math.max(-1, Math.min(1, -f[1] / Math.hypot(f[0], f[1], f[2])))) * 180 / Math.PI;
      }
    }
  };

  // 8. 划水不完整、提前出水 — hand lifts out at the waist instead of pushing past the thigh
  E['short-pull'] = {
    focus: 0.50,
    refTrail: ['right'],
    pose: function (P, p, H) {
      var keys = keysOnce('short-pull', function (K) {
        // elbow / fingertip targets solved for the shoulder position at each key (see the thread notes)
        return withKeys(K, 0.40, 0.70, [
          //  p     Eout   Efwd   Edown   Fout   Ffwd   Fdown   Pout  Pfwd  Pdown   wr
          [0.44,  0.82, -0.22,  0.53,  -0.29, -0.48,  0.82,   0.0, -1.0,  0.0,  0.05], // hand under the stomach, stops pushing
          [0.49,  0.87, -0.48, -0.10,  -0.21, -0.43,  0.88,  -0.3, -0.8,  0.2,  0.10], // elbow lifts while the hand is still at the waist
          [0.54,  0.73, -0.23, -0.65,   0.02, -0.64,  0.77,  -0.7, -0.5,  0.2,  0.15], // hand comes up beside the waist
          [0.58,  0.34, -0.14, -0.93,   0.38, -0.65,  0.66,  -0.8, -0.3,  0.3,  0.10], // out of the water at the waist, not at the thigh
          [0.63,  0.53,  0.23, -0.82,   0.45, -0.79,  0.43,  -0.6, -0.5,  0.2,  0.00], // straight into the recovery
          [0.68,  0.50,  0.32, -0.80,   0.55, -0.55,  0.45,  -0.6, -0.4,  0.2, -0.05]
        ]);
      }, H);
      return armsVariant(P, p, H, keys, 0.42, 0.68, 0.05);
    },
    metric: {
      label: '出水点相对髋部（正 = 在髋前方）', unit: 'cm', std: '标准：推到大腿旁再出水（髋后方，< 0）',
      ok: function (v) { return v < 0; },
      measure: function (sample) {
        var m = crossing(sample, +1, 0.35, 0.80); if (!m) return NaN;
        var J = m.joints; return 100 * (J.rightTip[0] - (J.rightHip[0] + J.leftHip[0]) / 2);
      }
    }
  };

  Object.keys(E).forEach(function (id) { E[id].id = id; });
  window.SwimCoach3D = window.SwimCoach3D || {};
  window.SwimCoach3D.freestyleErrors = E;
})();

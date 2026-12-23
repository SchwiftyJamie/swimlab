/* 自由泳分解练习的 3D 演示：和常见错误一样，在正确动作（freestyle.js 的 poseAt）之上改写姿态，
 * 通过 sceneApi.setVariant(drill) 切换，setVariant(null) 回到标准动作。文字内容在 js/data/drills.js（同一个 id）。
 *
 * drill = {
 *   id, isDrill: true,
 *   pose(P, p, H) → P        // P 是正确姿态（周期比例 p），H = { ARM_KEYS, cyclic, bump, TAU }
 *   speed                    // 可选：池底滚动速度 m/s（只打腿时游得慢）；speed × 1.4 s 取 0.7 m 的倍数，循环才无缝
 *   prop: 'kickboard'        // 可选：双手扶浮板
 *   hideTrails: true | ['left']  // 可选：不画手部轨迹（手不动时轨迹没有意义）
 *   focus                    // 选中时跳到的周期比例
 *   phases: [{ id, name, f }] // 可选：右侧"关键动作"改为练习自己的节点（f = 周期比例）；不给则沿用标准动作的
 *   phasesRepeat: n          // 可选：phases 在一个周期里重复 n 次（打腿每周期 3 次）
 *   loop: [f0, f1]           // 可选：选中时只循环这一段（周期比例）
 *   isDrillError             // 练习里的错误示范（id 写成 '<练习>:<错误>'，文字在 drills.js 的 demos）
 * }
 */
(function () {
  'use strict';
  var TAU = Math.PI * 2;

  function smooth(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  // 1 inside [a, b] (periodic), smooth ramps of width f on both sides
  function win(p, a, b, f) {
    var len = ((b - a) % 1 + 1) % 1, d = ((p - a) % 1 + 1) % 1;
    if (d <= len) return 1;
    var after = d - len, before = 1 - d;
    return Math.max(smooth(1 - after / f), smooth(1 - before / f));
  }
  function arm(E, F, Pm, wr) { return { E: E.slice(), F: F.slice(), P: Pm.slice(), wr: wr, a: 0, el: 0 }; }

  // six-beat flutter kick (same shape as the standard stroke), amplitude scaled
  // whip kick for one leg, u = the leg's own kick phase (3 kicks per stroke cycle). Thigh angle θ (+ = down):
  //   u 0 → 0.5  upbeat: the straight leg comes up from the hip (knee stays straight)
  //   u 0.5 → 1  downbeat: the thigh goes down first; the shin keeps its angle for a moment (it never flicks up),
  //              so the knee bends only because the thigh has moved on; then the shin and instep catch up and
  //              snap down like the tip of a whip, the knee is straight again by u 0.9
  function whipKick(u, bias, amp) {
    u = ((u % 1) + 1) % 1;
    bias = bias === undefined ? 0.06 : bias; amp = amp === undefined ? 0.22 : amp;
    function thigh(q) { return bias + amp * Math.cos(TAU * q); } // bottom at q 0, top at q 0.5
    var th = thigh(u), shin = th;
    if (u > 0.5 && u < 0.9) {
      var w = (u - 0.5) / 0.4;
      shin = thigh(0.5 + 0.4 * Math.pow(w, 6.5)); // same path as the thigh, but late: slow start, fast finish
    }
    var flex = th - shin;                          // >= 0: thigh ahead of the shin
    return { hip: th, knee: 0.04 + flex, ankle: 0.16 + 0.5 * flex };
  }

  // error: the thigh relaxes at the moment of greatest knee bend (u 0.82). It stops pressing and drifts back up while the knee
  // straightens, so the shin and instep never snap down: the leg straightens by the knee moving up, and the kick stays shallow.
  // The next upbeat starts from that shallow straight position.
  function relaxKick(u, bias, amp, sink, deep, R, up, pin, dip) {
    u = ((u % 1) + 1) % 1;
    bias = bias === undefined ? 0.06 : bias; amp = amp === undefined ? 0.22 : amp; sink = sink || 0; deep = deep || 0;
    R = R || 0.82;                                     // moment of greatest knee bend: the thigh arrives there and relaxes right away (no pause)
    pin = pin || 0;                                    // 0 = shin keeps its angle; 1 = shin angles up so the foot stays nearly flat in place
    dip = dip || 0;                                    // optional downward shin/toe sweep while the knee lifts back up (u in [R, 1])
    var top = bias - amp;
    var thR = bias + amp * 0.43 + deep;                // how far the thigh gets down
    var shinAt = function (th) {
      if (!pin) return top;
      var s = Math.sin(top) - pin * 0.71 * (Math.sin(th) - Math.sin(top)); // ≈ thigh / (shin + foot) length ratio
      return Math.asin(Math.max(-0.98, Math.min(0.98, s)));
    };
    var shinR = shinAt(thR);
    var low = up !== undefined ? top + up : 0.47 * thR + 0.53 * shinR + 0.01 + sink; // optional `up` decouples the upbeat lift from knee travel
    var th, shin;
    if (u < 0.5) {                                     // upbeat from the shallow straight position to the top
      th = shin = top + (low - top) * (0.5 + 0.5 * Math.cos(TAU * u));
    } else if (u < R) {                                // thigh drives down at once while the shin stays up / angles back: knee bends clearly
      var w = (u - 0.5) / (R - 0.5);
      var e = 0.6 * Math.sin(Math.PI / 2 * w) + 0.4 * (0.5 - 0.5 * Math.cos(Math.PI * w)); // quick but not jerky start, eases into R
      th = top + (thR - top) * e;
      shin = shinAt(th);
    } else {                                           // thigh relaxes back up onto the shin; optional dip lets the toes sweep down during the lift
      var t = (u - R) / (1 - R), a = smooth(t);
      shin = shinR + (low - shinR) * a + dip * Math.pow(Math.sin(Math.PI * t), 1.5);
      th = thR + (low - thR) * a;
    }
    var flex = Math.max(0, th - shin);
    return { hip: th, knee: 0.04 + flex, ankle: 0.16 + (pin ? 0.25 : 0.5) * flex };
  }

  // amp scales the thigh swing; bias = mean hip flexion (legs a little lower); kn = max extra knee bend
  function kick(p, off, amp, bias, kn) {
    var ph = TAU * 3 * p + off;
    var k = 0.5 - 0.5 * Math.sin(ph + 0.7);
    return { hip: (bias === undefined ? 0.04 : bias) + 0.20 * amp * Math.sin(ph), knee: 0.08 + (kn === undefined ? 0.40 * amp : kn) * k * k, ankle: 0.15 + 0.12 * Math.sin(ph - 0.9) };
  }

  // arm held straight forward, just under / at the surface (water frame: out, fwd, down)
  var REACH = { E: [0.02, 0.30, -0.02], F: [0.00, 1.00, 0.06], P: [0.0, 0.0, 1.0], wr: 0.05 };

  var DRILLS = {
    // 抓板打腿：双手扶板前伸，脸入水呼气，身体平，只看打腿
    kickboard: {
      id: 'kickboard', isDrill: true, prop: 'kickboard', hideTrails: true, speed: 1.0, focus: 0.0,
      phases: [{ id: 'kick-l', name: '左腿下打', f: 0.0 }, { id: 'kick-r', name: '右腿下打', f: 1 / 6 }], phasesRepeat: 3, // 每条腿一个周期打 3 次
      pose: function (P, p) {
        var hold = { E: [-0.035, 0.30, -0.06], F: [-0.03, 1.00, 0.00], P: [0.0, 0.0, 1.0], wr: -0.05 };
        P.right = arm(hold.E, hold.F, hold.P, hold.wr);
        P.left = arm(hold.E, hold.F, hold.P, hold.wr);
        // a little hip wiggle from the kick, no body roll
        P.hipRoll = 0.04 * Math.sin(TAU * 3 * p);
        P.torsoRoll = 0;
        P.headRel = 0; P.breath = 0; P.headPitch = -0.12; // face down in the water, exhaling
        P.pitch = -0.03; P.bob = -0.07 + 0.006 * Math.cos(TAU * 6 * p);
        // whip kick: right leg starts its downbeat at p = 1/6, left leg at p = 0 (and every 1/3 after that)
        P.rightLeg = whipKick(3 * p); P.leftLeg = whipKick(3 * p + 0.5);
        return P;
      }
    },

    // 抓板打腿 · 腿部特写慢动作：和正确的抓板打腿一样，画出右膝（紫）和右脚尖（黄）的轨迹，看鞭状传递
    'kickboard:whip': {
      id: 'kickboard:whip', isDrill: true, prop: 'kickboard', hideTrails: true, legTrails: true, speed: 1.0, focus: 1 / 6,
      // right leg (whipKick u = 3p): thigh starts down at the top (p 1/6, u 0.5), the shin lags → knee most bent (~18°), shin and instep
      // snap down (p 0.272, u 0.82) → knee straight again (p 0.30, u 0.9) → bottom, the straight leg comes back up (p 1/3, u 0)
      phases: [{ id: 'up', name: '直腿上抬', f: 0 }, { id: 'thigh-down', name: '大腿先下压', f: 1 / 6 }, { id: 'snap', name: '小腿脚背甩下', f: 0.272 }, { id: 'straight', name: '膝盖伸直', f: 0.30 }],
      loop: [0, 1 / 3], // 特写只循环右腿的一次打腿
      pose: function (P, p, H) { return DRILLS.kickboard.pose(P, p, H); }
    },

    // 抓板打腿的错误示范 3：膝盖最弯时大腿放松，膝盖往上走把腿伸直（腿部特写慢动作）
    'kickboard:relax': {
      // almost no straight-leg upbeat (kickUp = 0.03), ≈ 20 cm knee travel, ≈ 8 cm downward toe sweep during knee lift (≈ 13.3 cm total toe travel)
      id: 'kickboard:relax', kickBias: 0.00, kickAmp: 0.04, kickSink: 0.00, kickDeep: 0.394, kickR: 0.72, kickUp: 0.03, kickPin: 0.95, kickDip: 0.157, isDrill: true, isDrillError: true, prop: 'kickboard', hideTrails: true, legTrails: true, speed: 0.5, focus: 0.24,
      phases: [{ id: 'up', name: '直腿上抬', f: 0 }, { id: 'thigh-down', name: '大腿先下压', f: 1 / 6 }, { id: 'relax', name: '膝盖最弯时放松', f: 0.24 }, { id: 'knee-up', name: '膝盖上抬伸直', f: 0.30 }],
      loop: [0, 1 / 3],
      pose: function (P, p, H) {
        P = DRILLS.kickboard.pose(P, p, H);
        var V = DRILLS['kickboard:relax'];
        P.rightLeg = relaxKick(3 * p, V.kickBias, V.kickAmp, V.kickSink, V.kickDeep, V.kickR, V.kickUp, V.kickPin, V.kickDip); P.leftLeg = relaxKick(3 * p + 0.5, V.kickBias, V.kickAmp, V.kickSink, V.kickDeep, V.kickR, V.kickUp, V.kickPin, V.kickDip);
        return P;
      }
    },

    // 抓板打腿的错误示范 1：肩膀没放松，手往下压板、含胸 → 头和上身被顶起，髋和腿往下沉
    'kickboard:press': {
      id: 'kickboard:press', isDrill: true, isDrillError: true, prop: 'kickboard', hideTrails: true, speed: 1.0, focus: 0.0,
      phases: [{ id: 'kick-l', name: '左腿下打', f: 0.0 }, { id: 'kick-r', name: '右腿下打', f: 1 / 6 }], phasesRepeat: 3,
      pose: function (P, p, H) {
        P = DRILLS.kickboard.pose(P, p, H);
        // arms stiff, elbows a little bent, hands pushing the board under the water
        var press = { E: [-0.035, 0.27, 0.06], F: [-0.03, 0.93, 0.36], P: [0.0, 0.0, 1.0], wr: 0.1 };
        P.right = arm(press.E, press.F, press.P, press.wr);
        P.left = arm(press.E, press.F, press.P, press.wr);
        P.torsoPitch = 0.14;          // 含胸: chest caved, shoulders rolled forward over the board
        P.pitch = -0.19;              // body tilts: head and shoulders up, hips and legs down
        P.headPitch = 0.05;           // head lifted a little, looking forward
        P.bob = -0.085 + 0.006 * Math.cos(TAU * 6 * p);
        return P;
      }
    },

    // 抓板打腿的错误示范 2：屈膝打腿（像骑自行车），大腿几乎不动，只有小腿往下踢
    'kickboard:knee': {
      id: 'kickboard:knee', isDrill: true, isDrillError: true, prop: 'kickboard', hideTrails: true, speed: 0.5, focus: 0.07,
      phases: [{ id: 'kick-l', name: '左腿小腿踢水', f: 0.07 }, { id: 'kick-r', name: '右腿小腿踢水', f: 1 / 6 + 0.07 }], phasesRepeat: 3,
      pose: function (P, p, H) {
        P = DRILLS.kickboard.pose(P, p, H);
        function bike(off) {
          var ph = TAU * 3 * (p + 1 / 12) + off;
          var k = 0.5 + 0.5 * Math.sin(ph + 1.9);        // 1 = knee fully bent (heel pulled up toward the bottom)
          return { hip: 0.22 + 0.06 * Math.sin(ph), knee: 0.12 + 1.0 * k * k, ankle: 0.05 + 0.2 * k }; // knees drop, thighs hardly move
        }
        P.rightLeg = bike(0); P.leftLeg = bike(Math.PI);
        P.pitch = -0.07;               // hips drop a little: the kick pushes water down, not back
        return P;
      }
    },

    // 侧身打腿：左臂前伸、右臂贴体侧，身体侧转约 75°，持续打腿；脸朝下呼气，再只转头吸气
    'side-kick': {
      id: 'side-kick', isDrill: true, hideTrails: true, speed: 1.0, focus: 0.72,
      phases: [{ id: 'exhale', name: '脸朝下呼气', f: 0.0 }, { id: 'turn', name: '转头', f: 0.48 }, { id: 'inhale', name: '侧面吸气', f: 0.62 }, { id: 'back', name: '转回', f: 0.86 }],
      pose: function (P, p) {
        // body on its left side (left arm leads underneath), right shoulder and hip out of the water
        var roll = -1.30 + 0.035 * Math.sin(TAU * 3 * p);
        P.hipRoll = roll + 0.06; P.torsoRoll = -0.06;
        // head: face down (exhale) → turn with the head only to breathe → back
        var b = win(p, 0.60, 0.84, 0.13);
        P.breath = b;
        P.headRel = 1.12 * (1 - b) + (-0.2) * b;
        P.headPitch = -0.08;
        P.left = arm(REACH.E, REACH.F, REACH.P, REACH.wr);
        // right arm rests along the right side, palm on the thigh
        P.right = arm([0.00, -0.30, -0.05], [0.00, -1.00, -0.02], [0.0, 0.0, 1.0], 0.0);
        P.pitch = -0.035; P.bob = -0.066 + 0.005 * Math.cos(TAU * 6 * p);
        P.rightLeg = whipKick(3 * p); P.leftLeg = whipKick(3 * p + 0.5);
        return P;
      }
    },

    // 单侧换气（一镜一水）：就是标准动作的换气，演示时盯头和泳镜
    breathing: {
      id: 'breathing', isDrill: true, focus: 0.57, // 没有划手节奏（后交叉 = 标准动作本身），吸气最充分的一帧
      pose: function (P) { return P; }
    }
  };

  window.SwimCoach3D = window.SwimCoach3D || {};
  window.SwimCoach3D.freestyleDrills = DRILLS;
})();

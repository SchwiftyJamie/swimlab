/* SwimCoach 3D scene: breaststroke, hand-tuned keyframes.
 * Reuses the freestyle scene (swimmer, pool, views, trails) with its own motion: see `motion` in freestyle.js build().
 * Classic script (works from file://); load after freestyle.js.
 *
 * World axes: x = forward, y = up, z = swimmer's right. Water surface y = 0, hips at x = z = 0.
 * One cycle (p = 0..1), sequence 划手 → 吸气 → 收腿 → 伸手 → 蹬腿 → 滑行:
 *   0.00 滑行     streamline, legs together, toes pointed, face down between the arms
 *   0.16 外划     arms straight, hands press out to ~1.5 shoulder widths, palms turned out
 *   0.32 内划     catch: elbows bend and stay high, hands sweep down-in-up in front of the shoulders;
 *                 shoulders and head rise with the insweep (no head lift on its own), inhale at the end
 *   0.46 收手     hands meet under the chin, elbows squeeze in; legs start recovering
 *   0.54 伸手收腿  hands shoot forward, head returns between the arms; heels drawn toward the hips,
 *                 knees about hip width, feet end wider than the knees, dorsiflexed and turned out
 *   0.70 蹬腿     kick starts as the arms are almost straight: soles push back, out and in, finishing together, toes pointed
 */
(function () {
  'use strict';

  var DURATION = 1.6;            // model seconds per cycle (page 1× = 3.2 s)
  var SPEED = 2.1 / DURATION;    // average speed; 2.1 m per cycle keeps the pool loop seamless
  var TAU = Math.PI * 2;

  var PHASES = [
    { id: 'glide', f: 0.00 },
    { id: 'outsweep', f: 0.16 },
    { id: 'insweep', f: 0.32 },
    { id: 'gather', f: 0.46 },
    { id: 'recover', f: 0.54 },
    { id: 'kick', f: 0.70 }
  ];

  function cyclic(keys, col, p) {
    // periodic Catmull-Rom over [0,1); last key = first key
    p = ((p % 1) + 1) % 1;
    var n = keys.length, i = 0;
    while (i < n - 2 && p >= keys[i + 1][0]) i++;
    function K(j) {
      if (j < 0) return [keys[n - 1 + j][0] - 1, keys[n - 1 + j][col]];
      if (j > n - 1) return [keys[j - n + 1][0] + 1, keys[j - n + 1][col]];
      return [keys[j][0], keys[j][col]];
    }
    var k0 = K(i - 1), k1 = K(i), k2 = K(i + 1), k3 = K(i + 2);
    var h = k2[0] - k1[0], s = (p - k1[0]) / h;
    var m1 = (k2[1] - k0[1]) / (k2[0] - k0[0]) * h;
    var m2 = (k3[1] - k1[1]) / (k3[0] - k1[0]) * h;
    var s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * k1[1] + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * k2[1] + (s3 - s2) * m2;
  }
  function bump(p, center, width) {
    var d = ((p - center) % 1 + 1.5) % 1 - 0.5, x = Math.abs(d) / width;
    return x >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * x);
  }

  // ---------- arms (both arms the same; mirrored by the scene) ----------
  // Water-aligned frame at the shoulder: out = away from the midline, fwd = toward the head, down = toward the chest side.
  // E = elbow direction from the shoulder, F = forearm direction, P = palm normal, wr = wrist flexion toward the palm.
  var SL = [-0.21, 0.975, 0.07];  // streamline: hands meet in front of the head, just under the surface
  var ARM_KEYS = [
    //  p      Eout   Efwd   Edown    Fout   Ffwd   Fdown    Pout  Pfwd  Pdown   wr
    [0.00,  SL[0], SL[1], SL[2],   SL[0], SL[1], SL[2],    0.0,  0.0,  1.0,  0.00], // glide: streamline, palms down
    [0.14,  SL[0], SL[1], SL[2],   SL[0], SL[1], SL[2],    0.0,  0.0,  1.0,  0.00],
    [0.22,  0.10,  0.99,  0.08,    0.10,  0.99,  0.08,     0.6, -0.1,  0.8,  0.05], // outsweep: palms turn out ~45°
    [0.30,  0.26,  0.95,  0.16,    0.26,  0.94,  0.20,     0.7, -0.2,  0.7,  0.10], // hands ~1.5 shoulder widths, arms straight
    [0.35,  0.34,  0.91,  0.24,    0.20,  0.82,  0.54,     0.5, -0.5,  0.7,  0.12], // catch: elbows start to bend, stay high
    [0.40,  0.46,  0.80,  0.38,   -0.22,  0.55,  0.80,    -0.3, -0.7,  0.6,  0.08], // insweep: forearms near vertical, elbows above and wider than the hands
    [0.45,  0.32,  0.55,  0.77,   -0.50,  0.55,  0.56,    -0.85, -0.2, -0.1,  0.00], // hands sweep in and up toward each other, elbows still in front of the shoulders
    [0.49,  0.12,  0.30,  0.95,   -0.50,  0.80,  0.22,    -0.75,  0.0, -0.45,  0.00], // hands meet in front of the chin, palms in/up, elbows squeezed in
    [0.55,  0.04,  0.60,  0.80,   -0.42,  0.90,  0.05,    -0.4,  0.0,  0.7,  0.00], // hands start forward, palms turning down
    [0.62, -0.06,  0.90,  0.43,   -0.28,  0.96,  0.02,    -0.1,  0.0,  1.0,  0.00], // shoot forward just under the surface
    [0.70, SL[0], SL[1], SL[2] + 0.04, SL[0], SL[1], SL[2], 0.0,  0.0,  1.0,  0.00], // arms almost straight when the kick starts
    [0.76,  SL[0], SL[1], SL[2],   SL[0], SL[1], SL[2],    0.0,  0.0,  1.0,  0.00],
    [1.00,  SL[0], SL[1], SL[2],   SL[0], SL[1], SL[2],    0.0,  0.0,  1.0,  0.00]
  ];

  // ---------- legs (both the same; mirrored by the scene) ----------
  // hip = flexion, knee = flexion, ankle = from fully pointed toward dorsiflexion (≈1.6 = foot at ~90° to the shin),
  // abd = abduction (negative = squeezed together), rot = hip internal rotation (feet swing outside the knees),
  // twist = foot turned out about the shin axis. Radians.
  var LEG_KEYS = [
    //  p      hip    knee   ankle   abd    rot    twist
    [0.00,  0.02,  0.05,  0.15,  -0.09,  0.00,  0.00], // glide: legs together, toes pointed
    [0.36,  0.02,  0.06,  0.20,  -0.09,  0.00,  0.00], // legs stay long and quiet through the pull
    [0.46, -0.06,  0.10,  0.22,  -0.08,  0.00,  0.00], // hips open slightly so the legs stay high while the chest rises
    [0.52,  0.16,  0.65,  0.35,   0.04,  0.08,  0.00], // recovery starts as the hands meet: heels rise, knees drop little
    [0.60,  0.55,  1.50,  0.85,   0.10,  0.10,  0.10], // heels drawn toward the hips (slowly), knees about hip width, feet relaxed
    [0.67,  0.85,  2.15,  1.55,   0.12,  0.20,  0.55], // end of recovery: heels close to the hips, feet dorsiflexed and turned out, wider than the knees
    [0.71,  0.82,  2.15,  1.70,   0.13,  0.24,  0.62], // kick catch: soles face back
    [0.76,  0.55,  1.35,  1.60,   0.15,  0.22,  0.55], // fast drive back and out
    [0.81,  0.30,  0.45,  1.05,   0.08,  0.12,  0.30], // legs nearly straight, feet sweep in and slightly down
    [0.86,  0.14,  0.08,  0.35,  -0.07,  0.03,  0.05], // soles meet, toes pointed, feet a little below the body line
    [0.93,  0.04,  0.05,  0.17,  -0.09,  0.00,  0.00], // legs float back up into the glide
    [1.00,  0.02,  0.05,  0.15,  -0.09,  0.00,  0.00]
  ];

  // ---------- body ----------
  // pitch: whole body about the hips (negative = head up); torsoPitch: chest lifts over the hips; bob: hip height;
  // headPitch: neck (keeps the head in line with the spine, eyes down and slightly forward while breathing).
  var BODY_KEYS = [
    //  p      pitch   torsoP  bob     headP
    [0.00, -0.035,  0.00, -0.070, -0.02],
    [0.20, -0.035,  0.00, -0.072, -0.02],
    [0.32, -0.05,  -0.03, -0.080, -0.04],
    [0.40, -0.12,  -0.12, -0.095, -0.08],
    [0.47, -0.19,  -0.22, -0.110, -0.12], // chest, shoulders and head rise with the insweep; hips stay up: breathe
    [0.52, -0.18,  -0.20, -0.115, -0.12],
    [0.60, -0.09,  -0.08, -0.110, -0.06], // head drops back between the arms as the hands go forward
    [0.68, -0.05,   0.00, -0.100, -0.02],
    [0.78, -0.03,   0.00, -0.080, -0.02], // kick drives the hips up into the glide
    [1.00, -0.035,  0.00, -0.070, -0.02]
  ];

  function poseAt(p) {
    var a = function (i) { return cyclic(ARM_KEYS, i, p); };
    var arm = function () { return { E: [a(1), a(2), a(3)], F: [a(4), a(5), a(6)], P: [a(7), a(8), a(9)], wr: a(10), a: 0, el: 0 }; };
    var l = function (i) { return cyclic(LEG_KEYS, i, p); };
    var leg = function () { return { hip: l(1), knee: l(2), ankle: l(3), abd: 0, rot: l(5), twist: l(6), _abd: l(4) }; };
    var b = function (i) { return cyclic(BODY_KEYS, i, p); };
    var R = leg(), Lg = leg();
    R.abd = -R._abd; Lg.abd = Lg._abd;   // hip rotation.z: right leg (at -x in the rig) abducts with negative z
    return {
      p: p,
      right: arm(), left: arm(),
      hipRoll: 0, torsoRoll: 0, headRel: 0,
      breath: bump(p, 0.50, 0.12),
      pitch: b(1), torsoPitch: b(2), bob: b(3), headPitch: b(4),
      rightLeg: R, leftLeg: Lg
    };
  }

  // ---------- speed over the cycle (surges after the kick and the insweep, slowest while the legs recover) ----------
  function vel(p) {
    return 1 + 0.75 * bump(p, 0.80, 0.12) + 0.25 * bump(p, 0.03, 0.12) - 0.10 * bump(p, 0.22, 0.12)
      + 0.30 * bump(p, 0.44, 0.08) - 0.55 * bump(p, 0.64, 0.10);
  }
  var NT = 400, CUM = [0];
  for (var i = 0; i < NT; i++) CUM.push(CUM[i] + vel((i + 0.5) / NT));
  for (i = 0; i <= NT; i++) CUM[i] /= CUM[NT];
  function distAt(p) { // fraction (0..1) of the cycle distance covered at p
    var f = Math.max(0, Math.min(1, p)) * NT, k = Math.min(NT - 1, Math.floor(f));
    return CUM[k] + (CUM[k + 1] - CUM[k]) * (f - k);
  }

  // ---------- water surface ----------
  function waterY(x, z, p, dist) {
    var ph = TAU * p, xw = x + dist;
    var y = 0.016 * Math.sin(TAU * xw / 2.1 * 2 + ph) +
            0.010 * Math.sin(TAU * (xw / 2.1 * 3 + z * 0.6) - ph * 2) +
            0.007 * Math.sin(TAU * (z / 1.3) + ph * 3);
    // bow wave in front of the shoulders while the upper body is up, trough behind it
    var up = bump(p, 0.50, 0.16);
    y += (0.015 + 0.05 * up) * Math.exp(-((x - 0.95) * (x - 0.95) * 9 + z * z * 7));
    y -= 0.05 * up * Math.exp(-((x - 0.55) * (x - 0.55) * 14 + (Math.abs(z) - 0.25) * (Math.abs(z) - 0.25) * 18));
    // wake behind, stronger after the kick
    if (x < 0.0) y += (0.008 + 0.012 * bump(p, 0.9, 0.2)) * Math.exp(-z * z * 4) * Math.sin(TAU * (x * 1.4 - p * 2)) * Math.exp(x * 0.5);
    return y;
  }

  var MOTION = { duration: DURATION, speed: SPEED, poseAt: poseAt, phases: PHASES, distAt: distAt, waterY: waterY };

  var sceneDef = {
    duration: DURATION,
    create: function (containerEl, opts) {
      var base = window.SwimCoach3D && window.SwimCoach3D.freestyle;
      if (!base) return Promise.reject(new Error('breaststroke.js 需要先加载 freestyle.js'));
      return base.create(containerEl, Object.assign({}, opts || {}, { motion: MOTION }));
    }
  };

  window.SwimCoach3D = window.SwimCoach3D || {};
  window.SwimCoach3D.breaststroke = sceneDef;
  window.SwimCoach3D.breaststrokePoseAt = poseAt;
  if (window.SwimCoach && typeof window.SwimCoach.registerScene === 'function') {
    window.SwimCoach.registerScene('breaststroke', sceneDef);
  }
})();

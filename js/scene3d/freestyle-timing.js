/* 自由泳划手节奏（前交叉 / 中交叉 / 后交叉）：叠加在正确动作（freestyle.js 的 poseAt）之上。
 * 单臂动作完全沿用正确关键帧，只改变每只手在周期里的时间分配，两臂始终相差半个周期。
 * 定义："一只手入水时，另一只手处在单臂周期的哪个位置"（cross，0 = 入水，0.5 = 推水结束）。
 * 多出来的时间放在入水后的前伸阶段（手在头前停留更久），其余动作按比例加快，周期总长不变。
 *
 * timing = {
 *   id, name, cross, note,
 *   pose(P, p, H) → P     // 与常见错误的 variant 同一接口，通过 sceneApi.setVariant 使用
 *   timeOf(q)             // 单臂动作比例 q → 周期时间比例（用于关键动作时间）
 *   phaseOf(u)            // 周期时间比例 u → 单臂动作比例
 *   period                // 页面上 1× 时一个周期的秒数（前 3.0 / 中 2.8 / 后 2.5）
 *   identity              // true = 动作与正确动作相同（后交叉），只是周期不同
 * }
 * 页面 UI：js/ui/timing.js。不改动 freestyle.js。
 */
(function () {
  'use strict';
  var N = 2000;
  var GLIDE_C = 0.075, GLIDE_W = 0.075; // 入水后前伸 / 停留的区间（单臂比例 0–0.15）

  function bump(q, c, w) {
    var d = ((q - c) % 1 + 1.5) % 1 - 0.5, x = Math.abs(d) / w;
    return x >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * x);
  }
  function wrap(x) { return ((x % 1) + 1) % 1; }

  function make(def) {
    var c = def.cross, M = 0, Mc = 0, i, q, m;
    for (i = 0; i < N; i++) { q = (i + 0.5) / N; m = bump(q, GLIDE_C, GLIDE_W) / N; M += m; if (q < c) Mc += m; }
    var k = c >= 0.5 ? 0 : (0.5 - c) / (Mc - 0.5 * M);
    var T = new Float64Array(N + 1);
    for (i = 0; i < N; i++) T[i + 1] = T[i] + (1 + k * bump((i + 0.5) / N, GLIDE_C, GLIDE_W)) / N;
    var tot = T[N]; for (i = 0; i <= N; i++) T[i] /= tot;

    function timeOf(q) {
      q = wrap(q); var x = q * N, j = Math.min(N - 1, Math.floor(x));
      return T[j] + (T[j + 1] - T[j]) * (x - j);
    }
    function phaseOf(u) {
      u = wrap(u); var lo = 0, hi = N;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (T[mid] <= u) lo = mid; else hi = mid; }
      var span = T[lo + 1] - T[lo];
      return (lo + (span > 0 ? (u - T[lo]) / span : 0)) / N;
    }
    // 转体、换气、打腿跟着划手一起后移：右手推水收尾（单臂 0.56）时换气，和正确动作一致
    var shift = timeOf(0.56) - 0.56;
    return {
      id: def.id, name: def.name, cross: c, note: def.note, period: def.period, identity: k === 0, isTiming: true,
      timeOf: timeOf, phaseOf: phaseOf,
      pose: function (P, p, H) {
        if (k === 0) return P;
        var base = window.SwimCoach3D && window.SwimCoach3D.poseAt;
        if (!base) return P;
        // 每只手取自正确动作在"它自己的单臂比例"那一刻的姿态，所以正确动作里对单侧手臂的处理
        // （如换气侧前手延迟抱水）会原样保留；身体、头、腿取自后移 shift 的正确姿态
        var Q = base(wrap(p - shift));
        var qr = phaseOf(p), ql = phaseOf(p + 0.5);
        Q.p = p;
        Q.right = base(qr).right;
        Q.left = base(wrap(ql - 0.5)).left;
        return Q;
      }
    };
  }

  var LIST = [
    { id: 'front', name: '前交叉', cross: 0.15, period: 3.0, note: '一只手入水时，另一只手还伸在头前方，刚开始抱水。划距长、省力，适合初学者和长距离。' },
    { id: 'mid', name: '中交叉', cross: 0.30, period: 2.8, note: '一只手入水时，另一只手在肩部下方抓水、开始拉水。推进衔接，适合大多数中距离和日常训练。' },
    { id: 'rear', name: '后交叉', cross: 0.50, period: 2.5, note: '一只手入水时，另一只手已划到腹部以下、正在推水收尾。划频高、推进连续，适合短距离冲刺。' }
  ].map(make);

  var byId = {};
  LIST.forEach(function (t) { byId[t.id] = t; });
  window.SwimCoach3D = window.SwimCoach3D || {};
  window.SwimCoach3D.freestyleTiming = { list: LIST, byId: byId, defaultId: 'mid' };
})();

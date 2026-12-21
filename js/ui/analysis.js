/* 分析面板：俯视小图、实时读数、角度曲线（悬停提示 + 表格视图）。 */
(function (SC) {
  'use strict';
  var U = SC.util, get = U.get, fmt = U.fmt;
  function $(id) { return document.getElementById(id); }
  var C = {
    left: '#338ced', right: '#2fbf63', s3: '#a77bf3', s4: '#d28e05',
    grid: '#1c2b39', axis: '#6d8193', text: '#9fb0c0', textHi: '#e8eef4', body: '#c9d4df',
    band: 'rgba(126,227,234,0.07)', play: '#7ee3ea', surface: '#0f1923'
  };
  var N = 140; // 曲线采样点数

  /* 曲线系列：顺序固定，颜色跟随实体（左=蓝，右=绿） */
  var SERIES = [
    { id: 'lElbow', name: '左肘角', path: 'arms.left.elbow', color: C.left, on: true },
    { id: 'rElbow', name: '右肘角', path: 'arms.right.elbow', color: C.right, on: true },
    { id: 'roll', name: '身体转动', path: 'bodyRoll', color: C.s3, on: true },
    { id: 'head', name: '头部转动', path: 'headYaw', color: C.s4, on: false }
  ];

  function setupCanvas(cv) {
    var dpr = window.devicePixelRatio || 1, r = cv.getBoundingClientRect();
    var w = Math.max(1, r.width), h = Math.max(1, r.height);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  SC.initAnalysis = function (app, player) {
    var samples = [], info = null, lastMetrics = null, hoverT = null, phases = [];

    /* ---------- 俯视小图 ---------- */
    var mini = $('minimap');
    function drawMinimap(m) {
      var c = setupCanvas(mini), ctx = c.ctx, w = c.w, h = c.h;
      ctx.clearRect(0, 0, w, h);
      var s = Math.min(w, h) / 2.6, cx = w / 2, cy = h / 2 + 0.1 * s;
      // 前进方向朝上：x→ -screenY，z(右)→ +screenX
      function P(v) { return [cx + v[1] * s, cy - (v[0] - 0.2) * s]; }
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      for (var g = -1.2; g <= 1.21; g += 0.3) {
        var a = P([g + 0.2, -1.5]), b = P([g + 0.2, 1.5]);
        ctx.beginPath(); ctx.moveTo(0, a[1]); ctx.lineTo(w, b[1]); ctx.stroke();
        var e = P([-1.5, g]); ctx.beginPath(); ctx.moveTo(e[0], 0); ctx.lineTo(e[0], h); ctx.stroke();
      }
      ctx.setLineDash([4, 4]); ctx.strokeStyle = C.axis;
      var t0 = P([2, 0]), t1 = P([-2, 0]);
      ctx.beginPath(); ctx.moveTo(t0[0], 0); ctx.lineTo(t1[0], h); ctx.stroke(); ctx.setLineDash([]);

      // 一个周期的手部轨迹（淡）
      ['left', 'right'].forEach(function (side) {
        var key = side + 'Hand';
        ctx.strokeStyle = side === 'left' ? 'rgba(51,140,237,.35)' : 'rgba(231,102,36,.35)';
        ctx.lineWidth = 1.5; ctx.beginPath();
        samples.forEach(function (sm, i) {
          var v = get(sm.m, 'top.' + key); if (!v) return;
          var q = P(v); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
        });
        ctx.stroke();
      });

      var top = m && m.top; if (!top) return;
      var lS = top.leftShoulder || [0.45, -0.2], rS = top.rightShoulder || [0.45, 0.2];
      var lH = top.leftHip || [0, -0.1], rH = top.rightHip || [0, 0.1];
      function line(a, b, col, wd) { var p = P(a), q = P(b); ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); }
      function dot(v, col, r) { if (!v) return; var p = P(v); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = C.surface; ctx.lineWidth = 2; ctx.stroke(); }
      var mid = function (a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
      line(mid(lH, rH), mid(lS, rS), '#3a4d60', 0.16 * s);
      line(lS, rS, C.body, 3); line(lH, rH, C.body, 3);
      if (top.leftHand) line(lS, top.leftHand, C.left, 3);
      if (top.rightHand) line(rS, top.rightHand, C.right, 3);
      if (top.leftFoot) line(lH, top.leftFoot, C.left, 3);
      if (top.rightFoot) line(rH, top.rightFoot, C.right, 3);
      dot(top.head, C.body, 0.09 * s);
      dot(top.leftHand, C.left, 5); dot(top.rightHand, C.right, 5);
      dot(top.leftFoot, C.left, 4); dot(top.rightFoot, C.right, 4);
    }

    /* ---------- 实时读数 ---------- */
    function deg(v) { return v === undefined ? '—' : fmt(v) + '°'; }
    function cm(v) { if (v === undefined) return '—'; var r = Math.round(v * 100); return (r === 0 ? 0 : r) + ' cm'; }
    function drawReadout(t, m) {
      $('readTime').textContent = t.toFixed(2) + ' s';
      $('mLS').textContent = deg(get(m, 'arms.left.shoulder'));
      $('mLE').textContent = deg(get(m, 'arms.left.elbow'));
      $('mLD').textContent = cm(get(m, 'arms.left.handDepth'));
      $('mRS').textContent = deg(get(m, 'arms.right.shoulder'));
      $('mRE').textContent = deg(get(m, 'arms.right.elbow'));
      $('mRD').textContent = cm(get(m, 'arms.right.handDepth'));
      var roll = get(m, 'bodyRoll');
      $('mRoll').textContent = roll === undefined ? '—' : fmt(Math.abs(roll)) + '° ' + (Math.abs(roll) < 2 ? '' : roll > 0 ? '右' : '左');
      $('mHead').textContent = deg(get(m, 'headYaw'));
      var lf = get(m, 'legs.left.footDepth'), rf = get(m, 'legs.right.footDepth');
      $('mKick').textContent = lf === undefined || rf === undefined ? '—' : cm(Math.abs(lf - rf));
    }

    /* ---------- 曲线 ---------- */
    var cv = $('curves'), tip = $('curveTip'), legend = $('curveLegend');
    SERIES.forEach(function (s) {
      var b = document.createElement('button');
      b.setAttribute('aria-pressed', String(s.on));
      b.innerHTML = '<i style="background:' + s.color + '"></i>' + s.name;
      b.addEventListener('click', function () { s.on = !s.on; b.setAttribute('aria-pressed', String(s.on)); drawCurves(); });
      legend.appendChild(b);
    });
    var PAD = { l: 34, r: 62, t: 10, b: 20 };
    var geo = null;

    function seriesRange() {
      var lo = Infinity, hi = -Infinity;
      SERIES.forEach(function (s) {
        if (!s.on) return;
        samples.forEach(function (sm) { var v = get(sm.m, s.path); if (v !== undefined) { lo = Math.min(lo, v); hi = Math.max(hi, v); } });
      });
      if (!isFinite(lo)) { lo = 0; hi = 180; }
      lo = Math.floor(lo / 30) * 30; hi = Math.ceil(hi / 30) * 30;
      if (hi - lo < 60) hi = lo + 60;
      return [lo, hi];
    }

    function drawCurves() {
      var c = setupCanvas(cv), ctx = c.ctx, w = c.w, h = c.h;
      ctx.clearRect(0, 0, w, h);
      if (!info || !samples.length) return;
      var r = seriesRange(), D = info.duration;
      var X = function (t) { return PAD.l + t / D * (w - PAD.l - PAD.r); };
      var Y = function (v) { return h - PAD.b - (v - r[0]) / (r[1] - r[0]) * (h - PAD.t - PAD.b); };
      geo = { X: X, Y: Y, w: w, h: h };

      // 当前动作区间
      var cur = app.getCurrentPhase && app.getCurrentPhase();
      if (cur) {
        var list = phases.filter(function (p) { return p.t !== null; }), i = list.indexOf(cur);
        var end = i < list.length - 1 ? list[i + 1].t : D;
        ctx.fillStyle = C.band; ctx.fillRect(X(cur.t), PAD.t, X(end) - X(cur.t), h - PAD.t - PAD.b);
      }
      // 网格 + y 轴
      ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = C.axis; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      for (var v = r[0]; v <= r[1] + 0.01; v += 30) {
        ctx.beginPath(); ctx.moveTo(PAD.l, Y(v)); ctx.lineTo(w - PAD.r, Y(v)); ctx.stroke();
        ctx.fillText(v + '°', PAD.l - 5, Y(v));
      }
      // 动作分界线
      ctx.setLineDash([2, 3]); ctx.strokeStyle = '#2a3d4f';
      phases.forEach(function (p) { if (p.t === null) return; ctx.beginPath(); ctx.moveTo(X(p.t), PAD.t); ctx.lineTo(X(p.t), h - PAD.b); ctx.stroke(); });
      ctx.setLineDash([]);
      // x 轴刻度
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      var step = D > 2 ? 0.5 : 0.25;
      for (var tt = 0; tt <= D + 1e-6; tt += step) ctx.fillText(tt.toFixed(2) + 's', X(tt), h - PAD.b + 5);

      // 线
      var ends = [];
      SERIES.forEach(function (s) {
        if (!s.on) return;
        ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
        var started = false, lastV;
        samples.forEach(function (sm) {
          var val = get(sm.m, s.path); if (val === undefined) return;
          started ? ctx.lineTo(X(sm.t), Y(val)) : ctx.moveTo(X(sm.t), Y(val));
          started = true; lastV = val;
        });
        ctx.stroke();
        if (started) ends.push({ s: s, y: Y(lastV) });
      });
      // 末端直接标注（简单避让）
      ends.sort(function (a, b) { return a.y - b.y; });
      for (var k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 13) ends[k].y = ends[k - 1].y + 13;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = C.text;
      ends.forEach(function (e) {
        ctx.fillStyle = e.s.color; ctx.fillRect(w - PAD.r + 5, e.y - 1, 8, 2);
        ctx.fillStyle = C.text; ctx.fillText(e.s.name, w - PAD.r + 16, e.y);
      });

      // 播放头
      var pt = player.time;
      ctx.strokeStyle = C.play; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(X(pt), PAD.t); ctx.lineTo(X(pt), h - PAD.b); ctx.stroke();
      if (lastMetrics) SERIES.forEach(function (s) {
        var val = get(lastMetrics, s.path); if (!s.on || val === undefined) return;
        ctx.fillStyle = s.color; ctx.strokeStyle = C.surface; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(X(pt), Y(val), 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      });
      // 悬停十字线
      if (hoverT !== null) {
        ctx.strokeStyle = 'rgba(232,238,244,.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(X(hoverT), PAD.t); ctx.lineTo(X(hoverT), h - PAD.b); ctx.stroke();
      }
    }

    function tAtX(x) {
      if (!geo || !info) return null;
      return U.clamp((x - PAD.l) / (geo.w - PAD.l - PAD.r), 0, 1) * info.duration;
    }
    function phaseNameAt(t) {
      var cur = null;
      phases.forEach(function (p) { if (p.t !== null && p.t <= t + 1e-4) cur = p; });
      return cur ? cur.name : '';
    }
    cv.addEventListener('pointermove', function (e) {
      var r = cv.getBoundingClientRect(), x = e.clientX - r.left;
      hoverT = tAtX(x); if (hoverT === null) return;
      var m = info.scene.getMetrics(hoverT);
      var rows = SERIES.filter(function (s) { return s.on; }).map(function (s) {
        return '<div class="row"><span><i style="background:' + s.color + '"></i>' + s.name + '</span><b>' + fmt(get(m, s.path)) + '°</b></div>';
      }).join('');
      tip.innerHTML = '<div class="muted">' + hoverT.toFixed(2) + ' s · ' + phaseNameAt(hoverT) + '</div>' + rows;
      tip.hidden = false;
      var tw = tip.offsetWidth, left = x + 14 + tw > r.width ? x - tw - 6 : x + 14;
      tip.style.left = (left + 8) + 'px'; tip.style.top = '6px';
      drawCurves();
    });
    cv.addEventListener('pointerleave', function () { hoverT = null; tip.hidden = true; drawCurves(); });
    cv.addEventListener('click', function (e) {
      var t = tAtX(e.clientX - cv.getBoundingClientRect().left);
      if (t !== null) { player.pause(); player.seek(t); }
    });

    function buildTable() {
      var on = SERIES;
      var html = '<table><thead><tr><th>动作</th><th>时间</th>' + on.map(function (s) { return '<th>' + s.name + '</th>'; }).join('') + '</tr></thead><tbody>';
      phases.forEach(function (p) {
        if (p.t === null) return;
        var m = info.scene.getMetrics(p.t);
        html += '<tr><td>' + p.name + '</td><td>' + p.t.toFixed(2) + ' s</td>' + on.map(function (s) { return '<td>' + fmt(get(m, s.path)) + '°</td>'; }).join('') + '</tr>';
      });
      $('curveTable').innerHTML = html + '</tbody></table>';
    }

    /* ---------- 事件 ---------- */
    SC.on('scene-ready', function (i) {
      info = i; phases = i.phases; samples = [];
      for (var k = 0; k <= N; k++) {
        var t = Math.min(k / N * i.duration, i.duration - 1e-4);
        samples.push({ t: t, m: i.scene.getMetrics(t) || {} });
      }
      buildTable();
      drawCurves();
    });
    SC.on('metrics', function (e) {
      lastMetrics = e.m;
      drawReadout(e.t, e.m); drawMinimap(e.m); drawCurves();
    });
    SC.on('phase-changed', function () { drawCurves(); });
    window.addEventListener('resize', function () { drawMinimap(lastMetrics); drawCurves(); });
  };
})(window.SwimCoach);

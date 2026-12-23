/* 划手节奏切换（前交叉 / 中交叉 / 后交叉），放在"3D 演示"控制栏里，只在标准演示时显示
 * （左侧选中常见错误时隐藏，错误演示用正确动作原本的节奏）。
 * 节奏数据：js/scene3d/freestyle-timing.js（SwimCoach3D.<stroke>Timing），通过 scene.setVariant 切换。 */
(function (SC) {
  'use strict';
  if (!SC || !SC.player) return;
  var player = SC.player;
  var sidebar = document.querySelector('.sidebar');
  if (!sidebar) return;

  var box = document.createElement('div');
  box.className = 'timing';
  box.hidden = true;
  box.innerHTML = '<div class="timing-head"><span class="muted">划手节奏</span></div>' +
    '<div class="segmented timing-seg" role="tablist" aria-label="划手节奏"></div>' +
    '<p class="timing-note"></p>';
  var firstRow = sidebar.querySelector('.side-row');
  var anchor = document.getElementById('viewTabs');
  sidebar.insertBefore(box, anchor ? anchor.nextSibling : (firstRow ? firstRow.nextSibling : null));
  // 放在视角提示之后
  var hint = sidebar.querySelector('.hint');
  if (hint) sidebar.insertBefore(box, hint.nextSibling);
  var seg = box.querySelector('.timing-seg'), note = box.querySelector('.timing-note');

  var data = null, current = null, errorOn = false, strokeId = (SC.state && SC.state.strokeId) || null;

  function scene() { return SC.state && !SC.state.placeholder ? SC.state.scene : null; }
  function timingData() { return (window.SwimCoach3D && window.SwimCoach3D[strokeId + 'Timing']) || null; }

  function resolvePhases(timing) {
    var s = scene(), stroke = SC.state.stroke, D = player.duration, sd = s.duration;
    var map = function (t) { return (timing ? timing.timeOf(t / sd) : t / sd) * D; };
    var times = {};
    (s.phases || []).forEach(function (p) { times[p.id] = map(p.t); });
    var list = (stroke.phases || []).map(function (p) {
      var t = p.frac === null ? null : (times[p.id] !== undefined ? times[p.id] : (timing ? timing.timeOf(p.frac) : p.frac) * D);
      return Object.assign({}, p, { t: t });
    });
    list.sort(function (a, b) { if (a.t === null) return 1; if (b.t === null) return -1; return a.t - b.t; });
    return list;
  }
  function emitPhases(timing) {
    var s = scene(); if (!s) return;
    SC.emit('scene-ready', { scene: s, duration: player.duration, phases: resolvePhases(timing), placeholder: false, fromTiming: true });
    SC.emit('time', player.time);
  }

  // 每种节奏的周期不同：页面时钟按节奏周期走，换算回场景自己的周期（场景代码不改）。
  // 场景的 setVariant 收到非节奏对象（常见错误或 null）时自动回到原周期。
  function hook(s) {
    if (s.__timingHooked) return;
    s.__timingHooked = true; s.__timingScale = 1;
    var set = s.setTime, gm = s.getMetrics, sv = s.setVariant;
    s.setTime = function (t) { return set.call(s, t * s.__timingScale); };
    if (gm) s.getMetrics = function (t) { return gm.call(s, t === undefined ? t : t * s.__timingScale); };
    s.setVariant = function (v) { s.__timingScale = v && v.isTiming && v.__scale ? v.__scale : 1; return sv.call(s, v); };
  }
  function setDuration(d) {
    var f = player.duration > 0 ? player.time / player.duration : 0;
    player.setDuration(d);
    player.seek(f * d);
  }
  function baseDuration() { var s = scene(); return s.duration * (SC.TIME_SCALE || 1); }

  function render() {
    seg.innerHTML = '';
    if (!data) return;
    data.list.forEach(function (t) {
      var b = document.createElement('button');
      b.setAttribute('role', 'tab'); b.dataset.id = t.id; b.textContent = t.name;
      b.addEventListener('click', function () { select(t.id); });
      seg.appendChild(b);
    });
    mark();
  }
  function mark() {
    seg.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.id === current)); });
    var t = data && data.byId[current];
    note.textContent = t ? t.note + '演示周期 ' + t.period.toFixed(1) + ' 秒。' : '';
  }
  function apply() {
    var s = scene(), t = data && data.byId[current];
    if (!s || !s.setVariant || !t || errorOn) return;
    hook(s);
    t.__scale = baseDuration() / t.period;
    s.setVariant(t);
    setDuration(t.period);
    emitPhases(t);
  }
  function select(id) {
    if (!data || !data.byId[id]) return;
    var changed = id !== current;
    current = id; mark();
    if (changed) apply();
  }
  function refresh() {
    var s = scene();
    data = timingData();
    box.hidden = !data || !s || !s.setVariant || errorOn;
    if (!data) return;
    if (!current || !data.byId[current]) current = data.defaultId;
    render();
  }

  SC.on('stroke-changed', function (s) { strokeId = s.id; current = null; errorOn = false; });
  SC.on('scene-ready', function (info) {
    if (info.fromTiming) return;
    // 场景（重新）挂载：等其他面板处理完这次 scene-ready 后，再套用当前节奏
    setTimeout(function () {
      refresh();
      var t = data && data.byId[current];
      if (t && !errorOn) apply();
    }, 0);
  });
  SC.on('error-selected', function (id) {
    var was = errorOn;
    errorOn = !!id;
    var t = data && data.byId[current], s = scene();
    box.hidden = !data || !s || !s.setVariant || errorOn;
    if (!t || !s) return;
    // 错误演示用正确动作原本的节奏、周期和关键动作时间（重新发出 scene-ready 后错误面板会跳到关键帧）
    if (errorOn && !was) setTimeout(function () { player.setDuration(baseDuration()); emitPhases(null); }, 0);
    else if (!errorOn && was) apply();
  });
})(window.SwimCoach);

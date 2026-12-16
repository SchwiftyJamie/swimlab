/* 应用入口：挂载场景、解析动作时间、把时钟接到场景和面板。 */
(function (SC) {
  'use strict';
  var player = new SC.Player();
  var viewport = document.getElementById('viewport');
  var badge = document.getElementById('stageBadge');

  // 页面时间 / 模型时间。模型周期 1.4 s，按 2 倍放慢作为"1×原速"，页面显示的秒数和帧号都按放慢后的时间算
  var TIME_SCALE = 2;
  SC.TIME_SCALE = TIME_SCALE;

  var state = { strokeId: null, stroke: null, scene: null, placeholder: true, view: 'side', display: 'full', token: 0 };
  SC.state = state;

  function resolvePhases(stroke, scene, duration) {
    var times = {};
    (scene.phases || []).forEach(function (p) { times[p.id] = p.t * TIME_SCALE; });
    var list = (stroke.phases || []).map(function (p) {
      var t = p.frac === null ? null : (times[p.id] !== undefined ? times[p.id] : p.frac * duration);
      return Object.assign({}, p, { t: t });
    });
    // 场景额外提供、数据里没有的动作也显示出来
    (scene.phases || []).forEach(function (p) {
      if (!list.some(function (q) { return q.id === p.id; })) list.push({ id: p.id, name: p.name || p.id, t: p.t * TIME_SCALE, tips: [], errors: [] });
    });
    list.sort(function (a, b) {
      if (a.t === null) return 1; if (b.t === null) return -1; return a.t - b.t;
    });
    return list;
  }

  function mount(strokeId) {
    var stroke = SC.getStroke(strokeId);
    var factory = SC.getScene(strokeId);
    var placeholder = !factory;
    if (placeholder) factory = SC.getScene('__placeholder');
    var token = ++state.token;

    if (!placeholder) { badge.hidden = false; badge.textContent = '3D 模型加载中…'; }
    Promise.resolve()
      .then(function () { return factory.create(viewport, {
        duration: stroke.defaultDuration, stroke: strokeId,
        view: state.view, display: state.display,
        onViewChange: function (v) { if (token === state.token) { state.view = v; SC.emit('view-changed', v); } }
      }); })
      .then(function (scene) {
        if (token !== state.token) { scene && scene.dispose && scene.dispose(); return; }
        if (state.scene && state.scene.dispose) state.scene.dispose();
        state.scene = scene; state.placeholder = placeholder;
        badge.hidden = !placeholder;
        if (placeholder) badge.textContent = '占位预览 · 3D 模型接入后自动替换';
        scene.resize && scene.resize(viewport.clientWidth, viewport.clientHeight);
        scene.setView && scene.setView(state.view);
        scene.setDisplay && scene.setDisplay(state.display);
        var duration = (scene.duration || stroke.defaultDuration) * TIME_SCALE;
        player.setDuration(duration);
        SC.emit('scene-ready', { scene: scene, duration: duration, phases: resolvePhases(stroke, scene, duration), placeholder: placeholder });
        onTime(player.time);
      })
      .catch(function (err) {
        console.error('[SwimCoach] 场景加载失败，改用占位场景', err);
        if (!placeholder && token === state.token) { SC._failed = SC._failed || {}; SC._failed[strokeId] = true; mountPlaceholder(strokeId); }
      });
  }
  function mountPlaceholder(strokeId) {
    var stroke = SC.getStroke(strokeId);
    ++state.token;
    var scene = SC.getScene('__placeholder').create(viewport, { duration: stroke.defaultDuration });
    if (state.scene && state.scene.dispose) state.scene.dispose();
    state.scene = scene; state.placeholder = true;
    badge.hidden = false; badge.textContent = '3D 模型加载失败 · 显示占位预览';
    scene.setView(state.view); scene.setDisplay(state.display);
    var duration = scene.duration * TIME_SCALE;
    player.setDuration(duration);
    SC.emit('scene-ready', { scene: scene, duration: duration, phases: resolvePhases(stroke, scene, duration), placeholder: true });
  }

  function onTime(t) {
    var s = state.scene; if (!s) return;
    s.setTime(t / TIME_SCALE);
    SC.emit('metrics', { t: t, m: (s.getMetrics && s.getMetrics(t / TIME_SCALE)) || {} });
  }
  SC.on('time', onTime);

  var app = {
    selectStroke: function (id) {
      var s = SC.getStroke(id);
      if (!s || !s.available || id === state.strokeId) return;
      state.strokeId = id; state.stroke = s;
      SC.emit('stroke-changed', s);
      mount(id);
    },
    setView: function (v) {
      state.view = v;
      state.scene && state.scene.setView && state.scene.setView(v);
      SC.emit('view-changed', v);
    },
    setDisplay: function (d) {
      state.display = d;
      state.scene && state.scene.setDisplay && state.scene.setDisplay(d);
      SC.emit('display-changed', d);
    }
  };
  SC.app = app;
  SC.player = player;

  // 场景内部改变视角（如占位场景拖动切到"自由"）时同步状态
  SC.on('view-changed', function (v) { state.view = v; });

  // 3D 模块晚于页面注册时，自动从占位场景切换过去
  SC.on('scene-registered', function (id) {
    if (id === state.strokeId && state.placeholder && !(SC._failed && SC._failed[id])) mount(id);
  });

  new ResizeObserver(function () {
    state.scene && state.scene.resize && state.scene.resize(viewport.clientWidth, viewport.clientHeight);
  }).observe(viewport);

  SC.initControls(app, player);
  SC.initPhases(app, player);
  SC.initSettings && SC.initSettings();
  SC.initErrors(app);
  SC.initLayout && SC.initLayout();

  app.setDisplay('full');
  app.setView('side');
  player.setSpeed(1);
  SC.emit('playstate', player.playing);
  app.selectStroke('freestyle');
})(window.SwimCoach);

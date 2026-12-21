/* 左侧栏「常见错误 / 分解练习」切换 + 分解练习列表。
 * 选中一项：切到它的视角，3D 区放这个练习的动作（js/scene3d/freestyle-drills.js，通过 scene.setVariant），
 * 下方讲解卡片（和常见错误共用 #errExplain）显示目的、做法要点、常见问题、纠正的错误。
 * 和常见错误互相跳转：练习里点错误名 → 常见错误；错误讲解里的"推荐练习"（js/ui/errors.js）→ 这里。
 * 对其他面板（划手节奏、关键动作），练习和常见错误一样：发出 error-selected('drill:<id>')，节奏切回原周期。 */
(function (SC) {
  'use strict';
  if (!SC || !SC.app) return;
  var app = SC.app, player = SC.player;
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var aside = document.querySelector('aside.errors');
  var errList = $('errorList'), box = $('drillList'), explain = $('errExplain'), demo = $('errDemo');
  var tabs = aside ? aside.querySelectorAll('.side-tab') : [];
  if (!aside || !box || !explain) return;

  // ---------- stage overlay: tag + exit, and the goggle readout for the breathing drill ----------
  var stage = document.querySelector('.stage');
  var over = document.createElement('div');
  over.className = 'drill-stage'; over.hidden = true;
  over.innerHTML = '<span class="drill-tag">分解练习 · <b></b></span><button class="stage-exit" title="退出分解练习，回到标准动作">返回标准示范</button>';
  stage.appendChild(over);
  var readout = document.createElement('div');
  readout.className = 'drill-readout'; readout.hidden = true;
  stage.appendChild(readout);

  var strokeId = null, data = null, byId = {}, selected = null, quiet = false;
  var demo = null; // 练习里的错误示范（drills.js 的 demos 之一），null = 正确动作
  function scene() { return SC.state && !SC.state.placeholder ? SC.state.scene : null; }
  function variants() { return (window.SwimCoach3D && window.SwimCoach3D[strokeId + 'Drills']) || {}; }
  function has3d(id) { var s = scene(); return !!(s && s.setVariant && variants()[id]); }
  function errName(id) { var E = SC.ERRORS && SC.ERRORS[strokeId]; var e = E && E.items.filter(function (x) { return x.id === id; })[0]; return e ? e.name : id; }

  // ---------- tabs ----------
  function setTab(name) {
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t.dataset.tab === name)); });
    errList.hidden = name !== 'errors';
    box.hidden = name !== 'drills';
  }
  tabs.forEach(function (t) { t.addEventListener('click', function () { setTab(t.dataset.tab); }); });

  // ---------- list ----------
  function render(id) {
    strokeId = id; data = SC.DRILLS && SC.DRILLS[id]; byId = {}; selected = null;
    box.innerHTML = ''; over.hidden = readout.hidden = true; demo = null;
    tabs.forEach(function (t) { if (t.dataset.tab === 'drills') t.hidden = !data; });
    if (!data) { setTab('errors'); return; }
    data.items.forEach(function (d) { byId[d.id] = d; });
    data.groups.forEach(function (g) {
      var items = data.items.filter(function (d) { return d.group === g.id; });
      if (!items.length) return;
      var sec = document.createElement('section');
      sec.className = 'err-group drill-group';
      sec.innerHTML = '<div class="err-group-head"><span>' + esc(g.name) + '</span><span class="err-count">' + items.length + '</span></div>';
      items.forEach(function (d) {
        var card = document.createElement('div');
        card.className = 'err-item drill-item';
        card.dataset.id = d.id;
        card.innerHTML = '<button class="err-btn" aria-expanded="false"><span>' + esc(d.name) + '</span><span class="drill-3d" hidden>3D</span></button>' +
          '<div class="err-detail" hidden><div class="drill-purpose">' + esc(d.purpose) + '</div>' + fixesHtml(d) + '</div>';
        card.querySelector('.err-btn').addEventListener('click', function () { select(selected === d.id ? null : d.id); });
        sec.appendChild(card);
      });
      box.appendChild(sec);
    });
    bindFixLinks(box);
    mark3d();
  }
  function fixesHtml(d) {
    if (!d.fixes || !d.fixes.length) return '';
    return '<div class="err-rel"><span class="rel-k fix">纠正</span>' + d.fixes.map(function (id) {
      return '<button class="drill-link" data-err="' + esc(id) + '">' + esc(errName(id)) + '</button>';
    }).join('') + '</div>';
  }
  function bindFixLinks(root) {
    root.querySelectorAll('.drill-link[data-err]').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        ev.stopPropagation();
        setTab('errors');
        if (SC.selectError) SC.selectError(b.dataset.err);
      });
    });
  }
  function mark3d() {
    box.querySelectorAll('.drill-item').forEach(function (card) { card.querySelector('.drill-3d').hidden = !has3d(card.dataset.id); });
  }

  // ---------- explain card (shared with 常见错误) ----------
  function list(items) { return '<ul>' + (items || []).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>'; }
  function renderExplain(d) {
    var g = data.groups.filter(function (x) { return x.id === d.group; })[0];
    if (demo) demo.hidden = true;
    $('errExplainHead').innerHTML = '<h2>' + esc(d.name) + '</h2><span class="explain-tag">分解练习' + (g ? ' · ' + esc(g.name) : '') + '</span>';
    $('errExplainBody').innerHTML =
      demoHtml(d) +
      '<p class="explain-look"><b>目的</b>' + esc(d.purpose) + '</p>' +
      '<div class="explain-grid">' +
        '<div class="explain-box fix"><h3>做法要点</h3>' + list(d.steps) + '</div>' +
        '<div class="explain-box cause"><h3>练的时候常见问题</h3>' + list(d.mistakes) + '</div>' +
        '<div class="explain-box drill-fixes"><h3>纠正的常见错误</h3><div class="drill-links">' +
          (d.fixes || []).map(function (id) { return '<button class="drill-link" data-err="' + esc(id) + '">' + esc(errName(id)) + ' →</button>'; }).join('') +
        '</div></div>' +
      '</div>' +
      (has3d(d.id) ? '<p class="explain-watch"><b>怎么看演示</b>' + esc(d.watch || '') + '</p>'
                   : '<p class="explain-watch drill-soon"><b>3D 演示</b>这个练习的 3D 动作还在制作，画面先显示标准动作。</p>');
    bindFixLinks($('errExplainBody'));
    $('errExplainBody').querySelectorAll('.drill-demo-toggle button').forEach(function (b) {
      b.addEventListener('click', function () { setDemo(b.dataset.demo || null); });
    });
    markDemo();
    explain.hidden = false;
  }
  // 正确 / 错误示范切换（只在有 demos 且 3D 可用时显示）
  function demoHtml(d) {
    if (!d.demos || !d.demos.length || !has3d(d.id)) return '';
    return '<div class="drill-demo"><div class="drill-demo-toggle" role="group" aria-label="正确动作 / 错误示范">' +
      '<button data-demo="" class="ok">✓ 正确动作</button>' +
      d.demos.map(function (x) {
        return x.kind === 'focus' ? '<button data-demo="' + esc(x.id) + '" class="focus">🔍 ' + esc(x.name) + '</button>'
                                  : '<button data-demo="' + esc(x.id) + '" class="bad">✗ ' + esc(x.name) + '</button>';
      }).join('') +
      '</div><div class="drill-demo-gist"></div></div>';
  }
  function markDemo() {
    var d = selected && byId[selected], body = $('errExplainBody');
    body.querySelectorAll('.drill-demo-toggle button').forEach(function (b) { b.setAttribute('aria-pressed', String((b.dataset.demo || null) === (demo && demo.id || null))); });
    var g = body.querySelector('.drill-demo-gist');
    if (g && d) {
      var x = demo || d.demos[0];
      g.innerHTML = demo && demo.kind === 'focus'
        ? '<div class="drill-demo-note">' + esc(demo.note || '') + '</div>' +
          legendHtml(demo) +
          (demo.watch ? '<div class="drill-demo-watch">' + esc(demo.watch) + '</div>' : '')
        : demo
        ? '<div class="m-gist bad on"><b>✗ 错误</b>' + esc(demo.bad) + '</div><div class="m-gist good"><b>✓ 正确</b>' + esc(demo.good) + '</div>' + legendHtml(demo) + (demo.watch ? '<div class="drill-demo-watch">' + esc(demo.watch) + '</div>' : '')
        : '<div class="drill-demo-hint">点上面的错误示范，3D 画面换成错误动作；再点「正确动作」换回来。</div>';
    }
    over.classList.toggle('is-error', !!(demo && demo.kind !== 'focus'));
    if (d) over.querySelector('b').textContent = d.name + demoLabel();
  }
  function legendHtml(x) {
    return x.legend ? '<div class="drill-legend">' + x.legend.map(function (l) { return '<span><i class="' + esc(l[0]) + '"></i>' + esc(l[1]) + '</span>'; }).join('') + '</div>' : '';
  }
  function setDemo(id) {
    var d = selected && byId[selected]; if (!d) return;
    demo = id ? (d.demos || []).filter(function (x) { return x.id === id; })[0] || null : null;
    restoreSpeed();
    if (demo && demo.view) app.setView(demo.view);
    else if (!demo && SC.state.view === 'legs') app.setView(d.views[0] || 'side'); // 特写镜头只在特写时用
    markDemo();
    apply();
  }

  // ---------- select ----------
  function mark() {
    box.classList.toggle('has-selection', !!selected);
    box.querySelectorAll('.drill-item').forEach(function (card) {
      var on = card.dataset.id === selected;
      card.classList.toggle('is-selected', on);
      card.querySelector('.err-btn').setAttribute('aria-expanded', String(on));
      card.querySelector('.err-detail').hidden = !on;
    });
  }
  function focusTime(v) { return (v && v.focus ? v.focus : 0) * (scene() ? scene().duration : 0) * (SC.TIME_SCALE || 1); }
  function drillPhases(v) {
    var s = scene(); if (!s || !v || !v.phases) return null;
    var D = s.duration * (SC.TIME_SCALE || 1);
    var n = v.phasesRepeat || 1, out = [];
    for (var k = 0; k < n; k++) v.phases.forEach(function (p) {
      var f = p.f + k / n;
      if (f < 1 - 1e-6) out.push({ id: p.id + (k ? '-' + k : ''), name: p.name, t: f * D, tips: [], errors: [] });
    });
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }
  function apply() {
    var s = scene(), d = selected && byId[selected], v = d && variants()[demo ? demo.variant : d.id];
    over.hidden = !d;
    if (d) over.querySelector('b').textContent = d.name + demoLabel();
    over.classList.toggle('is-error', !!(d && demo && demo.kind !== 'focus'));
    readout.hidden = !(v && d.id === 'breathing');
    if (!s || !s.setVariant) return;
    s.setVariant(v || null);
    // after 划手节奏 has reset the cycle (its own setTimeout), set this drill's key moments and jump to the focus frame
    setTimeout(function () {
      if (!selected || selected !== (d && d.id) || variants()[demo ? demo.variant : d.id] !== v) return;
      var base = s.duration * (SC.TIME_SCALE || 1);
      if (Math.abs(player.duration - base) > 1e-6) player.setDuration(base);
      var ph = drillPhases(v);
      if (ph) SC.emit('scene-ready', { scene: s, duration: base, phases: ph, placeholder: false, fromTiming: true, fromDrill: true });
      player.pause();
      player.seek(focusTime(v));
      if (v && v.loop) { player.setLoop([v.loop[0] * base, v.loop[1] * base]); loopSet = true; }
      // 特写慢动作：自动放慢并播放（离开时恢复原来的速度）
      if (demo && demo.speed) {
        if (savedSpeed === null) savedSpeed = player.speed;
        player.setSpeed(demo.speed);
        player.play();
      }
    }, 0);
  }
  var savedSpeed = null, loopSet = false;
  function restoreSpeed() {
    if (savedSpeed !== null) { player.setSpeed(savedSpeed); savedSpeed = null; }
    if (loopSet) { player.setLoop(null); loopSet = false; }
  }
  function demoLabel() { return !demo ? '' : demo.kind === 'focus' ? ' · ' + demo.name : ' · 错误：' + demo.name; }
  function select(id) {
    var was = selected;
    if (id && SC.clearError) { quiet = true; SC.clearError(); quiet = false; }
    selected = id && byId[id] ? id : null;
    demo = null; restoreSpeed();
    mark();
    var d = selected && byId[selected];
    if (d) {
      setTab('drills');
      if (d.views && d.views.length) app.setView(d.views[0]);
      renderExplain(d);
      SC.emit('error-selected', 'drill:' + d.id); // 划手节奏面板隐藏、回到原周期
      apply();
    } else if (was) {
      over.hidden = readout.hidden = true;
      explain.hidden = true;
      if (SC.state.view === 'legs') app.setView('side');
      var s = scene(); if (s && s.setVariant) s.setVariant(null);
      SC.emit('error-selected', null); // 划手节奏恢复，关键动作恢复标准动作
      if (SC.player) SC.emit('time', SC.player.time);
    }
  }
  over.querySelector('.stage-exit').addEventListener('click', function () { select(null); });
  // 讲解卡片上的"返回标准示范"由常见错误面板处理（它会清空变体并发出 error-selected(null)，下面的监听随之退出练习）

  // 常见错误被选中（或清空）时，练习的选中状态让位；变体由常见错误面板设置
  SC.on('error-selected', function (id) {
    if (quiet || (typeof id === 'string' && id.indexOf('drill:') === 0)) return;
    if (!selected) return;
    var hadPhases = !!drillPhases(variants()[selected]);
    selected = null; demo = null; restoreSpeed(); mark();
    if (SC.state.view === 'legs') app.setView('side');
    over.classList.remove('is-error');
    over.hidden = readout.hidden = true;
    // 练习自己的关键动作换回标准动作的（错误演示和练习一样不用划手节奏，划手节奏面板不会再发一次）
    if (id && hadPhases) emitStdPhases();
  });
  function emitStdPhases() {
    var s = scene(), stroke = SC.state && SC.state.stroke; if (!s || !stroke) return;
    var k = SC.TIME_SCALE || 1, D = s.duration * k, times = {};
    (s.phases || []).forEach(function (p) { times[p.id] = p.t * k; });
    var list = (stroke.phases || []).map(function (p) {
      return Object.assign({}, p, { t: p.frac === null ? null : (times[p.id] !== undefined ? times[p.id] : p.frac * D) });
    });
    list.sort(function (a, b) { if (a.t === null) return 1; if (b.t === null) return -1; return a.t - b.t; });
    SC.emit('scene-ready', { scene: s, duration: D, phases: list, placeholder: false, fromTiming: true, fromDrill: true });
  }

  // ---------- 一镜一水 readout ----------
  SC.on('metrics', function (ev) {
    if (readout.hidden) return;
    var m = ev.m || {}, g = m.goggles, mouth = m.mouth;
    if (!g || g.length < 2) { readout.innerHTML = ''; return; }
    var hi = g[0].aboveWater > g[1].aboveWater ? g[0] : g[1], lo = hi === g[0] ? g[1] : g[0];
    var turned = Math.abs(m.headYaw || 0) > 45;
    function st(x) { return x.aboveWater > 0.015 ? ['水上', 'up'] : x.aboveWater > -0.015 ? ['贴水面', 'mid'] : ['水下', 'down']; }
    var a = st(hi), b = st(lo), mo = mouth ? st({ aboveWater: mouth.aboveWater }) : null;
    readout.innerHTML = '<div class="ro-head">' + (turned ? '换气中' : '脸在水里') + '</div>' +
      (turned ? '<div class="ro-row"><span>上侧泳镜</span><b class="' + a[1] + '">' + a[0] + '</b></div>' +
                '<div class="ro-row"><span>下侧泳镜</span><b class="' + b[1] + '">' + b[0] + '</b></div>' +
                (mo ? '<div class="ro-row"><span>嘴</span><b class="' + mo[1] + '">' + mo[0] + '</b></div>' : '') +
                '<div class="ro-row"><span>头转动</span><b>' + Math.round(Math.abs(m.headYaw)) + '°</b></div>'
              : '<div class="ro-row"><span>两只泳镜</span><b class="down">水下</b></div>');
  });

  SC.on('stroke-changed', function (s) { render(s.id); });
  SC.on('scene-ready', function (info) {
    if (info && (info.fromTiming || info.fromDrill)) return;
    mark3d();
    // 3D 场景晚于页面加载（或重新挂载）时，补上当前练习的动作
    if (selected) setTimeout(function () { if (selected) { SC.emit('error-selected', 'drill:' + selected); apply(); } }, 0);
  });

  // 常见错误讲解里的"推荐练习"
  SC.drillsForError = function (errId) {
    if (!data) return [];
    return data.items.filter(function (d) { return (d.fixes || []).indexOf(errId) >= 0; }).map(function (d) { return { id: d.id, name: d.name }; });
  };
  SC.selectDrill = function (id) { select(id); };

  if (SC.state && SC.state.strokeId) render(SC.state.strokeId);
  setTab('errors');
})(window.SwimCoach);

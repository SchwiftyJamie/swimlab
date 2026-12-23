/* 左侧常见错误栏：按根源 / 换气 / 移臂 / 划水效率分组，标出因果。
 * 选中一项：高亮它的诱因和后果，切到最合适的视角；3D 区显示"错误 / 正确"切换和关键数值，
 * 3D 区下方显示讲解（表现、原因、后果、正确做法）。
 * 3D 错误动作来自 js/scene3d/freestyle-errors.js（SwimCoach3D.freestyleErrors），通过 scene.setVariant 切换。 */
(function (SC) {
  'use strict';
  var VIEW_NAME = {};
  (SC.VIEWS || []).forEach(function (v) { VIEW_NAME[v.id] = v.name; });
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  SC.initErrors = function (app) {
    var box = $('errorList'), demo = $('errDemo'), explain = $('errExplain'), stageMode = $('stageMode'), stageActions = $('stageActions');
    var data = null, selected = null, byId = {}, strokeId = null;
    var mode = 'error';          // 'error' | 'correct'
    var metricCache = {};        // id → { error, correct }

    function causesOf(id) {
      return data.items.filter(function (e) { return (e.leadsTo || []).indexOf(id) >= 0; });
    }
    function names(list) { return list.map(function (e) { return e.name; }).join('、'); }
    function variants() { var V = window.SwimCoach3D && window.SwimCoach3D[strokeId + 'Errors']; return V || {}; }
    function scene() { return SC.state && SC.state.scene; }
    function canDemo(id) { var s = scene(); return !!(s && s.setVariant && variants()[id]); }

    function detailHtml(e) {
      var causes = causesOf(e.id), effects = (e.leadsTo || []).map(function (id) { return byId[id]; });
      var rows = '';
      if (causes.length) rows += '<div class="err-rel"><span class="rel-k cause">诱因</span>' + names(causes) + '</div>';
      if (effects.length || e.tail) rows += '<div class="err-rel"><span class="rel-k effect">导致</span>' + names(effects) + (e.tail ? (effects.length ? '、' : '') + e.tail : '') + '</div>';
      return rows;
    }

    // 推荐练习（js/ui/drills.js 提供；点击跳到分解练习）
    function drillsHtml(e) {
      var ds = SC.drillsForError ? SC.drillsForError(e.id) : [];
      if (!ds.length) return '';
      return '<div class="explain-drills"><b>推荐练习</b>' + ds.map(function (d) {
        return '<button class="drill-link" data-drill="' + esc(d.id) + '">' + esc(d.name) + ' →</button>';
      }).join('') + '</div>';
    }
    function list(items) { return '<ul>' + items.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>'; }
    function renderExplain(e) {
      if (!e) { explain.hidden = true; $('errExplainHead').innerHTML = $('errExplainBody').innerHTML = ''; return; }
      var g = data.groups.filter(function (x) { return x.id === e.group; })[0];
      $('errExplainHead').innerHTML = '<h2>' + esc(e.name) + '</h2>' + (g ? '<span class="explain-tag">' + esc(g.name) + '</span>' : '');
      $('errExplainBody').innerHTML =
        '<p class="explain-look"><b>表现</b>' + esc(e.look || '') + '</p>' +
        '<div class="explain-grid">' +
          '<div class="explain-box cause"><h3>原因</h3>' + list(e.causes || []) + '</div>' +
          '<div class="explain-box effect"><h3>后果</h3>' + list(e.effects || []) + '</div>' +
          '<div class="explain-box fix"><h3>正确做法</h3>' + list(e.fix || []) + '</div>' +
        '</div>' +
        (e.watch ? '<p class="explain-watch"><b>怎么看演示</b>' + esc(e.watch) + '</p>' : '') +
        drillsHtml(e);
      $('errExplainBody').querySelectorAll('.drill-link[data-drill]').forEach(function (b) {
        b.addEventListener('click', function () { if (SC.selectDrill) SC.selectDrill(b.dataset.drill); });
      });
      explain.hidden = false;
    }

    // ---------- 3D 演示 ----------
    function fmtVal(v, unit) {
      if (v === null || v === undefined || isNaN(v)) return '—';
      return (unit === 'cm' && v > 0 ? '+' : '') + Math.round(v) + (unit === '°' ? '°' : ' ' + unit);
    }
    function measure(id) {
      if (metricCache[id]) return metricCache[id];
      var s = scene(), v = variants()[id];
      if (!s || !s.getMetrics || !v || !v.metric) return null;
      var sample = function (p) { return s.getMetrics(p * s.duration); };
      var out = {};
      try {
        s.setVariant(v); out.error = v.metric.measure(sample);
        s.setVariant(v.correctVariant || null); out.correct = v.metric.measure(sample);
      } catch (err) { console.error('[SwimCoach] 错误演示测量失败', err); return null; }
      return (metricCache[id] = out);
    }
    // 一句话对比（不显示量化数值）；量化测量仍保留在 freestyle-errors.js 的 metric 里，供核对用
    function renderMetric(id) {
      var e = byId[id], el = $('errDemoMetric'), g = e && e.gist;
      if (!g) { el.innerHTML = ''; return; }
      el.innerHTML =
        '<div class="m-gist bad' + (mode === 'error' ? ' on' : '') + '"><b>✗ 错误</b>' + esc(g.bad) + '</div>' +
        '<div class="m-gist good' + (mode === 'correct' ? ' on' : '') + '"><b>✓ 正确</b>' + esc(g.good) + '</div>';
    }
    function applyVariant() {
      var s = scene(); if (!s || !s.setVariant) return;
      var v = selected ? variants()[selected] : null;
      if (mode !== 'error') v = (v && v.correctVariant) || null; // 正确示范 = 标准动作（下半身沉用前交叉），轨迹颜色同标准示范（左蓝右绿）
      s.setVariant(v || null);
      updateLegend(selected ? variants()[selected] : null);
      if (SC.player) SC.emit('time', SC.player.time); // 同步读数面板
    }
    function updateLegend(v) {
      var lg = $('errDemoLegend'), sides = v && v.refTrail ? v.refTrail : [];
      lg.hidden = !sides.length;
      if (!sides.length) return;
      var ok = $('errLegendOk'), r = sides.indexOf('right') >= 0, l = sides.indexOf('left') >= 0;
      ok.querySelector('i.r').hidden = !r; ok.querySelector('i.l').hidden = !l;
      $('errLegendErr').hidden = mode !== 'error';
    }
    function jumpToFocus() {
      var v = variants()[selected], s = scene();
      if (!v || !s || !SC.player) return;
      SC.player.pause();
      SC.player.seek(v.focus * s.duration * (SC.TIME_SCALE || 1));
    }
    function setMode(m) {
      mode = m;
      demo.querySelectorAll('.err-demo-toggle button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.mode === m)); });
      stageMode.textContent = m === 'error' ? '错误动作' : '正确动作';
      stageMode.title = m === 'error' ? '点击切换到正确动作' : '点击切换到错误动作';
      stageMode.classList.toggle('correct', m !== 'error');
      if (selected) renderMetric(selected); // 测量会临时切换动作，先测再套用当前模式
      applyVariant();
    }
    demo.querySelectorAll('.err-demo-toggle button').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.dataset.mode); });
    });
    $('errDemoJump').addEventListener('click', jumpToFocus);
    stageMode.addEventListener('click', function () { setMode(mode === 'error' ? 'correct' : 'error'); });
    $('stageExit').addEventListener('click', function () { select(null); });
    $('explainExit').addEventListener('click', function () { select(null); });

    function showDemo(e) {
      if (!e || !canDemo(e.id)) { demo.hidden = stageActions.hidden = true; return; }
      var v = variants()[e.id];
      demo.hidden = stageActions.hidden = false;
      setMode('error');
      jumpToFocus();
    }

    function render(id) {
      strokeId = id;
      data = SC.ERRORS && SC.ERRORS[id];
      box.innerHTML = ''; selected = null; byId = {}; metricCache = {};
      demo.hidden = stageActions.hidden = true; renderExplain(null);
      if (!data) { box.innerHTML = '<p class="err-empty">暂无</p>'; return; }
      data.items.forEach(function (e) { byId[e.id] = e; });
      data.groups.forEach(function (g) {
        var items = data.items.filter(function (e) { return e.group === g.id; });
        var sec = document.createElement('section');
        sec.className = 'err-group err-group-' + g.id;
        sec.innerHTML = '<div class="err-group-head"><span>' + g.name + '</span><span class="err-count">' + items.length + '</span></div>' +
          (g.note ? '<div class="err-group-note">' + g.note + '</div>' : '');
        items.forEach(function (e, i) {
          if (g.chain && i > 0) {
            var prev = items[i - 1];
            var linked = (prev.leadsTo || []).indexOf(e.id) >= 0;
            var arrow = document.createElement('div');
            arrow.className = 'err-arrow';
            arrow.textContent = linked ? '↓ ' + (prev.linkWord || '导致') : '·';
            sec.appendChild(arrow);
          }
          var card = document.createElement('div');
          card.className = 'err-item';
          card.dataset.id = e.id;
          card.innerHTML = '<button class="err-btn" aria-expanded="false">' + e.name + '</button><div class="err-detail" hidden>' + detailHtml(e) + '</div>';
          card.querySelector('.err-btn').addEventListener('click', function () { select(selected === e.id ? null : e.id); });
          sec.appendChild(card);
        });
        if (g.id === 'root') {
          var fan = document.createElement('div');
          fan.className = 'err-arrow';
          fan.textContent = '↓ 引发换气和移臂问题';
          sec.appendChild(fan);
        }
        box.appendChild(sec);
      });
    }

    function select(id) {
      selected = id;
      var e = id && byId[id];
      var causes = e ? causesOf(id).map(function (x) { return x.id; }) : [];
      var effects = e ? (e.leadsTo || []) : [];
      box.querySelectorAll('.err-item').forEach(function (card) {
        var cid = card.dataset.id, on = cid === id;
        card.classList.toggle('is-selected', on);
        card.classList.toggle('is-cause', causes.indexOf(cid) >= 0);
        card.classList.toggle('is-effect', effects.indexOf(cid) >= 0);
        card.querySelector('.err-btn').setAttribute('aria-expanded', String(on));
        card.querySelector('.err-detail').hidden = !on;
      });
      box.classList.toggle('has-selection', !!id);
      if (e && e.views.length) app.setView(e.views[0]);
      renderExplain(e);
      if (e) showDemo(e); else { demo.hidden = stageActions.hidden = true; mode = 'error'; applyVariant(); }
      SC.emit('error-selected', id);
    }

    // 给分解练习面板用：从练习跳到某个错误；选中练习前清掉当前错误
    SC.selectError = function (id) { if (byId[id]) select(id); };
    SC.clearError = function () { if (selected) select(null); };

    SC.on('stroke-changed', function (s) { render(s.id); });
    // 3D 场景晚于页面加载（或重新挂载）时，补上当前选中错误的演示
    SC.on('scene-ready', function () {
      metricCache = {};
      var e = selected && byId[selected];
      if (e) showDemo(e); else demo.hidden = stageActions.hidden = true;
    });
  };
})(window.SwimCoach);

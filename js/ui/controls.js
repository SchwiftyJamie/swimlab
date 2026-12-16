/* 控件：泳姿切换、显示模式、视角、时间轴、播放、倍速、快捷键。 */
(function (SC) {
  'use strict';
  var U = SC.util;
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function speedLabel(s) { return s === 1 ? '1×' : '1/' + Math.round(1 / s) + '×'; }

  SC.initControls = function (app, player) {
    /* 泳姿 */
    var strokeTabs = $('strokeTabs');
    SC.STROKES.forEach(function (s) {
      var b = el('button', { 'class': 'stroke-tab', role: 'tab', 'data-id': s.id },
        s.name + (s.available ? '' : '<small>即将推出</small>'));
      if (!s.available) { b.disabled = true; b.title = s.name + '：即将推出'; }
      b.addEventListener('click', function () { app.selectStroke(s.id); });
      strokeTabs.appendChild(b);
    });
    SC.on('stroke-changed', function (s) {
      strokeTabs.querySelectorAll('.stroke-tab').forEach(function (b) {
        b.setAttribute('aria-selected', String(b.dataset.id === s.id));
      });
      $('titleEn').textContent = s.en; $('titleZh').textContent = s.name;
    });

    /* 显示模式 */
    var chips = $('displayChips');
    SC.DISPLAYS.forEach(function (d) {
      var b = el('button', { 'class': 'chip', 'data-id': d.id, 'aria-pressed': 'false' }, d.name);
      b.addEventListener('click', function () { app.setDisplay(d.id); });
      chips.appendChild(b);
    });
    SC.on('display-changed', function (id) {
      chips.querySelectorAll('.chip').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.id === id)); });
    });

    /* 视角 */
    var tabs = $('viewTabs');
    SC.VIEWS.forEach(function (v, i) {
      var b = el('button', { role: 'tab', 'data-id': v.id, title: v.name + '（快捷键 ' + (i + 1) + '）' }, v.name);
      b.addEventListener('click', function () { app.setView(v.id); });
      tabs.appendChild(b);
    });
    SC.on('view-changed', function (id) {
      tabs.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.id === id)); });
    });

    /* 倍速 */
    var speeds = $('speeds');
    SC.SPEEDS.forEach(function (s) {
      var b = el('button', { 'data-s': s, 'aria-pressed': 'false', title: speedLabel(s) + ' 速' }, speedLabel(s));
      b.addEventListener('click', function () { player.setSpeed(s); });
      speeds.appendChild(b);
    });
    SC.on('speed', function (s) {
      speeds.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.s === s)); });
    });

    /* 播放 */
    var btnPlay = $('btnPlay');
    btnPlay.addEventListener('click', function () { player.toggle(); });
    $('btnPrev').addEventListener('click', function () { player.step(-1); });
    $('btnNext').addEventListener('click', function () { player.step(1); });
    SC.on('playstate', function (p) {
      btnPlay.textContent = p ? '❚❚' : '▶';
      btnPlay.setAttribute('aria-label', p ? '暂停' : '播放');
    });

    /* 时间轴 */
    var scrub = $('scrubber'), dragging = false, wasPlaying = false;
    scrub.addEventListener('pointerdown', function () { dragging = true; wasPlaying = player.playing; player.pause(); });
    scrub.addEventListener('input', function () { player.seek(scrub.value / 1000 * player.duration); });
    function endDrag() { if (dragging) { dragging = false; if (wasPlaying) player.play(); } }
    scrub.addEventListener('pointerup', endDrag);
    scrub.addEventListener('change', endDrag);
    SC.on('time', function (t) {
      var k = t / player.duration;
      if (!dragging) scrub.value = Math.round(k * 1000);
      scrub.style.setProperty('--p', (k * 100).toFixed(2) + '%');
      $('timeNow').textContent = t.toFixed(2);
      $('frameNow').textContent = player.frame();
    });
    SC.on('scene-ready', function (info) {
      $('timeTotal').textContent = info.duration.toFixed(2);
      $('frameTotal').textContent = player.totalFrames();
      var marks = $('scrubMarks'); marks.innerHTML = '';
      info.phases.forEach(function (p) {
        if (p.t === null) return;
        var m = el('span', { 'data-id': p.id, title: p.name });
        m.style.left = (p.t / info.duration * 100) + '%';
        marks.appendChild(m);
      });
    });
    SC.on('phase-changed', function (p) {
      $('scrubMarks').querySelectorAll('span').forEach(function (m) { m.classList.toggle('active', !!p && m.dataset.id === p.id); });
    });

    /* 快捷键 */
    document.addEventListener('keydown', function (e) {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range') return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'Space') { e.preventDefault(); player.toggle(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); player.step(e.shiftKey ? -10 : -1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); player.step(e.shiftKey ? 10 : 1); }
      else if (/^[1-5]$/.test(e.key)) { app.setView(SC.VIEWS[+e.key - 1].id); }
    });
  };
})(window.SwimCoach);

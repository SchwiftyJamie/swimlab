/* 关键动作列表 + 当前动作要点卡片 + 循环当前动作。 */
(function (SC) {
  'use strict';
  function $(id) { return document.getElementById(id); }

  SC.initPhases = function (app, player) {
    var grid = $('phaseGrid'), btnLoop = $('btnLoop');
    var phases = [], current = null, override = null, looping = false;

    function timed() { return phases.filter(function (p) { return p.t !== null; }); }
    function phaseAt(t) {
      var list = timed(), cur = list[0] || null;
      list.forEach(function (p) { if (p.t <= t + 1e-4) cur = p; });
      return cur;
    }
    function rangeOf(p) {
      var list = timed(), i = list.indexOf(p);
      var end = i >= 0 && i < list.length - 1 ? list[i + 1].t : player.duration;
      return [p.t, end];
    }

    function renderTips(p) {
      if (!p || !$('tipsTitle')) return;
      $('tipsTitle').textContent = p.name;
      $('tipsCue').textContent = p.cue || '';
      $('tipsGood').innerHTML = (p.tips || []).map(function (s) { return '<li>' + s + '</li>'; }).join('');
      $('tipsBad').innerHTML = (p.errors || []).map(function (s) { return '<li>' + s + '</li>'; }).join('');
    }
    function markCurrent() {
      var shown = override || current;
      grid.querySelectorAll('.phase-btn').forEach(function (b) {
        b.setAttribute('aria-current', String(!!shown && b.dataset.id === shown.id));
      });
      renderTips(shown);
      $('stagePhase').textContent = current ? current.name : '';
    }

    function setLoop(on) {
      looping = on;
      btnLoop.setAttribute('aria-pressed', String(on));
      player.setLoop(on && current ? rangeOf(current) : null);
      if (on) player.play();
    }
    btnLoop.addEventListener('click', function () { setLoop(!looping); });

    SC.on('scene-ready', function (info) {
      phases = info.phases; current = null; override = null; looping = false;
      btnLoop.setAttribute('aria-pressed', 'false');
      grid.innerHTML = '';
      phases.forEach(function (p) {
        if (p.t === null) return; // 全程类动作（如打腿）不单独列出
        var b = document.createElement('button');
        b.className = 'phase-btn' + (p.t === null ? ' wide' : '');
        b.dataset.id = p.id;
        b.innerHTML = '<span>' + p.name + '</span><span class="t">' + (p.t === null ? '全程' : p.t.toFixed(2) + ' s') + '</span>';
        b.addEventListener('click', function () {
          if (p.t === null) { override = p; markCurrent(); return; }
          override = null;
          player.pause();
          player.seek(p.t);
          if (looping) { player.setLoop(rangeOf(p)); player.play(); }
        });
        grid.appendChild(b);
      });
      current = phaseAt(player.time);
      markCurrent();
      SC.emit('phase-changed', current);
    });

    SC.on('playstate', function (playing) { if (playing && override) { override = null; markCurrent(); } });

    SC.on('time', function (t) {
      var p = phaseAt(t);
      if (p !== current) {
        current = p;
        if (looping && !player.loopRange) player.setLoop(rangeOf(p));
        markCurrent();
        SC.emit('phase-changed', current);
      }
    });

    app.getCurrentPhase = function () { return current; };
  };
})(window.SwimCoach);

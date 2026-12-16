/* 右上角设置面板：黑夜 / 白天模式切换（记在 localStorage，默认暗黑）。 */
(function (SC) {
  'use strict';
  var KEY = 'swimcoach.theme';

  function getTheme() {
    try { return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'; } catch (e) { return 'dark'; }
  }
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(KEY, t); } catch (e) {}
    SC.emit && SC.emit('theme-changed', t);
  }
  SC.getTheme = getTheme;
  SC.setTheme = applyTheme;

  SC.initSettings = function () {
    var btn = document.getElementById('settingsBtn');
    var panel = document.getElementById('settingsPanel');
    var seg = document.getElementById('themeSeg');
    if (!btn || !panel) return;

    function mark(t) {
      seg.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-checked', String(b.dataset.theme === t)); });
    }
    mark(getTheme());
    seg.querySelectorAll('button').forEach(function (b) {
      b.addEventListener('click', function () { applyTheme(b.dataset.theme); mark(b.dataset.theme); });
    });

    function open(on) {
      panel.hidden = !on;
      btn.setAttribute('aria-expanded', String(on));
    }
    btn.addEventListener('click', function (e) { e.stopPropagation(); open(panel.hidden); });
    document.addEventListener('click', function (e) { if (!panel.hidden && !panel.contains(e.target)) open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { open(false); btn.focus(); } });
  };
})(window.SwimCoach);

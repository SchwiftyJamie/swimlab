/* 演示错误动作时（讲解卡片显示）缩小 3D 画面高度，让画面、控制条和讲解卡片同屏可见。 */
(function (SC) {
  'use strict';
  SC.initLayout = function () {
    var layout = document.querySelector('.layout');
    var stage = document.querySelector('.stage');
    var playbar = document.querySelector('.playbar');
    var explain = document.getElementById('errExplain');
    if (!layout || !stage || !explain) return;
    var wide = window.matchMedia('(min-width: 1101px)');
    var MIN_H = 260, GAP = 16, BOTTOM = 24;

    function fit() {
      var on = !explain.hidden && wide.matches;
      layout.classList.toggle('demo-mode', on);
      if (!on) { layout.style.removeProperty('--demo-stage-h'); return; }
      var top = stage.getBoundingClientRect().top + window.scrollY;
      var avail = window.innerHeight - top - (playbar ? playbar.offsetHeight + GAP : 0) - explain.offsetHeight - GAP - BOTTOM;
      var natural = stage.offsetWidth * 9 / 16;
      var h = Math.round(Math.max(MIN_H, Math.min(natural, avail)));
      layout.style.setProperty('--demo-stage-h', h + 'px');
    }

    new MutationObserver(fit).observe(explain, { attributes: true, attributeFilter: ['hidden'] });
    new ResizeObserver(fit).observe(explain);
    window.addEventListener('resize', fit);
    if (wide.addEventListener) wide.addEventListener('change', fit);
    fit();
  };
})(window.SwimCoach);

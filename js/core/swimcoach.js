/* SwimCoach 全局命名空间：场景注册表 + 简单事件总线 + 工具函数。
 * 经典脚本（非 ES module），保证 file:// 双击打开可用。 */
(function (global) {
  'use strict';

  var listeners = {};
  var scenes = {};

  var SwimCoach = {
    version: '0.1.0',

    /* ---------- 事件 ---------- */
    on: function (name, fn) {
      (listeners[name] = listeners[name] || []).push(fn);
      return function off() {
        listeners[name] = (listeners[name] || []).filter(function (f) { return f !== fn; });
      };
    },
    emit: function (name, payload) {
      (listeners[name] || []).slice().forEach(function (fn) {
        try { fn(payload); } catch (e) { console.error('[SwimCoach] listener error on', name, e); }
      });
    },

    /* ---------- 场景注册（3D 模块通过这里接入，见 INTERFACE.md） ---------- */
    registerScene: function (strokeId, factory) {
      if (!factory || typeof factory.create !== 'function') {
        console.error('[SwimCoach] registerScene: factory.create(container, opts) is required');
        return;
      }
      scenes[strokeId] = factory;
      SwimCoach.emit('scene-registered', strokeId);
    },
    getScene: function (strokeId) { return scenes[strokeId] || null; },
    hasScene: function (strokeId) { return !!scenes[strokeId]; },

    /* ---------- 工具 ---------- */
    util: {
      clamp: function (v, a, b) { return Math.max(a, Math.min(b, v)); },
      lerp: function (a, b, k) { return a + (b - a) * k; },
      wrap: function (t, d) { return ((t % d) + d) % d; },
      fmt: function (v, digits) {
        if (v === undefined || v === null || isNaN(v)) return '—';
        return Number(v).toFixed(digits === undefined ? 0 : digits);
      },
      get: function (obj, path) {
        return path.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, obj);
      }
    }
  };

  global.SwimCoach = SwimCoach;
})(window);

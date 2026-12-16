/* 播放器：页面统一持有时钟，场景只负责按 setTime(t) 渲染。 */
(function (SC) {
  'use strict';
  var U = SC.util;

  function Player() {
    this.duration = 1;
    this.fps = 60;            // 用于显示帧号和逐帧步进
    this.time = 0;
    this.speed = 0.5;
    this.playing = true;
    this.loopRange = null;    // [t0, t1] 循环某个阶段；null 表示整个周期
    this._last = null;
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  Player.prototype._tick = function (now) {
    if (this._last !== null && this.playing) {
      var dt = Math.min(0.1, (now - this._last) / 1000) * this.speed;
      var t = this.time + dt;
      if (this.loopRange) {
        var a = this.loopRange[0], b = this.loopRange[1];
        if (t >= b || t < a) t = a + U.wrap(t - a, b - a);
      } else {
        t = U.wrap(t, this.duration);
      }
      this._set(t);
    }
    this._last = now;
    requestAnimationFrame(this._tick);
  };

  Player.prototype._set = function (t) {
    this.time = t;
    SC.emit('time', t);
  };

  Player.prototype.setDuration = function (d) {
    this.duration = d;
    this.loopRange = null;
    this._set(U.wrap(this.time, d));
  };
  Player.prototype.seek = function (t) { this._set(U.clamp(t, 0, this.duration - 1e-6)); };
  Player.prototype.play = function () { this.playing = true; SC.emit('playstate', true); };
  Player.prototype.pause = function () { this.playing = false; SC.emit('playstate', false); };
  Player.prototype.toggle = function () { this.playing ? this.pause() : this.play(); };
  Player.prototype.setSpeed = function (s) { this.speed = s; SC.emit('speed', s); };
  Player.prototype.step = function (frames) {
    this.pause();
    this._set(U.wrap(this.time + frames / this.fps, this.duration));
  };
  Player.prototype.setLoop = function (range) { this.loopRange = range; SC.emit('loop', range); };
  Player.prototype.frame = function () { return Math.round(this.time * this.fps); };
  Player.prototype.totalFrames = function () { return Math.round(this.duration * this.fps); };

  SC.Player = Player;
})(window.SwimCoach);

/* Lets Tank 教学档案 · 共享交互脚本（零网络依赖）
   1. 底部阅读进度条
   2. 测验即时反馈（等长选项由 HTML 提供，正确项用 data-ok="1" 标记）
   3. 标题 RGB glitch 仅在载入时短促播放一次
   4. 可选暗色切换按钮 [data-theme-toggle]（默认不需要）
*/
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  ready(function () {
    // ---- progress bar -----------------------------------------------------
    var bar = document.querySelector('.progress');
    var fill = bar ? bar.querySelector('i') : null;
    function updateProgress() {
      if (!fill) return;
      var doc = document.documentElement;
      var max = (doc.scrollHeight - window.innerHeight);
      var ratio = max > 0 ? (window.scrollY || doc.scrollTop) / max : 1;
      ratio = Math.max(0.06, Math.min(1, ratio));
      fill.style.width = (ratio * 100).toFixed(1) + '%';
      if (bar) bar.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
    }
    if (bar) {
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
    }
    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress);

    // ---- glitch once on load ---------------------------------------------
    var headings = document.querySelectorAll('.glitch');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce && headings.length) {
      window.setTimeout(function () {
        for (var i = 0; i < headings.length; i++) headings[i].classList.add('run');
        window.setTimeout(function () {
          for (var j = 0; j < headings.length; j++) headings[j].classList.remove('run');
        }, 700);
      }, 180);
    }

    // ---- quizzes ----------------------------------------------------------
    var quizzes = document.querySelectorAll('.quiz');
    for (var q = 0; q < quizzes.length; q++) {
      (function (quiz) {
        var feedback = quiz.querySelector('.quiz-feedback');
        var options = Array.prototype.slice.call(quiz.querySelectorAll('.option'));
        var locked = false;

        function disableAll() {
          for (var k = 0; k < options.length; k++) options[k].setAttribute('aria-disabled', 'true');
        }

        for (var i = 0; i < options.length; i++) {
          options[i].setAttribute('aria-disabled', 'false');
          options[i].addEventListener('click', function () {
            if (locked || this.getAttribute('aria-disabled') === 'true') return;
            if (this.getAttribute('data-ok') === '1') {
              locked = true;
              this.classList.add('correct');
              disableAll();
              if (feedback) {
                feedback.textContent = quiz.getAttribute('data-correct') || '回答正确。';
                feedback.classList.remove('bad');
                feedback.classList.add('good');
              }
            } else {
              this.classList.add('wrong');
              this.setAttribute('aria-disabled', 'true');
              if (feedback) {
                feedback.textContent = quiz.getAttribute('data-wrong') || '还不对，回到本章要点再看一眼，然后重试。';
                feedback.classList.remove('good');
                feedback.classList.add('bad');
              }
            }
          });
        }
      })(quizzes[q]);
    }

    // ---- optional theme toggle -------------------------------------------
    var toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) {
      toggle.addEventListener('click', function () {
        var dark = document.documentElement.classList.toggle('dark');
        try { localStorage.setItem('lt-teach-theme', dark ? 'dark' : 'light'); } catch (e) {}
        toggle.textContent = dark ? '浅色' : '深色';
      });
    }
  });
})();

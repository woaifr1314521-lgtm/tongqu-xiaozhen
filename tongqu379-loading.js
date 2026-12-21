/* 童趣小镇 加载提速补丁（dev 分支新增，不改人物/模型/动作，不改学习玩法）
   1) 注册 Service Worker：第二次打开时，页面/脚本走缓存后台更新，
      已下载过的 GLB/音乐直接走缓存，不再重复下载十几 MB。
   2) 首页：手指/鼠标碰到某科卡片时，才预加载那一科页面
      （不一次性预加载三科，避免平板白白下载 10MB）。
   全部防御式 try/catch，失败静默，不影响原游戏。 */
(function () {
  'use strict';
  if (window.__TQ379_LOADING__) return;
  window.__TQ379_LOADING__ = true;
  var state = { sw: 'pending', prefetched: [] };
  window.TONGQU_LOADING379 = { state: function () { return JSON.parse(JSON.stringify(state)); } };

  function idle(fn) {
    if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 4000 });
    else setTimeout(fn, 1200);
  }

  /* 首页卡片预加载：只预加载孩子正要点的那一科 */
  try {
    var cards = document.querySelectorAll('a.card[href]');
    Array.prototype.forEach.call(cards, function (a) {
      var done = false;
      function prefetch() {
        if (done) return; done = true;
        try {
          var link = document.createElement('link');
          link.rel = 'prefetch';
          link.href = a.getAttribute('href');
          link.as = 'document';
          document.head.appendChild(link);
          state.prefetched.push(link.href);
        } catch (e) {}
      }
      a.addEventListener('pointerenter', prefetch, { passive: true });
      a.addEventListener('touchstart', prefetch, { passive: true });
      a.addEventListener('focus', prefetch);
    });
  } catch (e) {}

  /* Service Worker：等页面空闲再注册，不抢首屏资源 */
  function registerSW() {
    try {
      if (!('serviceWorker' in navigator)) { state.sw = 'unsupported'; return; }
      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        state.sw = 'skipped-non-secure'; return;
      }
      navigator.serviceWorker.register('sw.js').then(function () {
        state.sw = 'registered';
      }).catch(function () { state.sw = 'failed'; });
    } catch (e) { state.sw = 'failed'; }
  }
  if (document.readyState === 'complete') idle(registerSW);
  else window.addEventListener('load', function () { idle(registerSW); });
})();

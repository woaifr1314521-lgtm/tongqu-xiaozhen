/* 童趣小镇 分区域加载补丁（dev 分支新增，不改人物/模型/动作，不改学习玩法）
   原版进镇时：12 种花草的近景+远景模型(约9.3MB)和 30 个环境摆件(约1.4MB)
   会和人物、近处建筑一起抢下载和解析，首开更慢。
   本补丁把“非核心”资源排队延后：
   - 立即加载（核心）：人物脚本、近处建筑(原版已按距离加载)、室内、学习物品、音乐。
   - 延后第一批：远景花草 assets/flora/（15~38 米外才看得见）。
   - 延后第二批：环境摆件 assets/environment/（长椅、路灯、小动物等）。
   释放时机：加载画面消失（已进镇）或打开 18 秒后（兜底，防加载画面异常时永远不加载），
   然后逐个慢慢放行，不再一窝蜂。?region=off 可关闭本补丁做对比。
   全部防御式 try/catch，失败静默，不影响原游戏。 */
(function () {
  'use strict';
  if (window.__TQ380_REGION__) return;
  window.__TQ380_REGION__ = true;
  var off = /[?&]region=off\b/.test(location.search);
  var state = { off: off, held: 0, released: 0, byCat: {}, startedAt: Date.now(), releaseAt: 0 };
  window.TONGQU_REGION380 = { state: function () { return JSON.parse(JSON.stringify(state)); } };
  if (off) return;

  function category(url) {
    var u = String(url || '');
    if (u.indexOf('assets/flora/') >= 0) return 'far-flora';       /* 远景花草 */
    if (u.indexOf('assets/environment/') >= 0) return 'env';       /* 环境摆件 */
    return null;                                                    /* 其余全部核心，立即加载 */
  }

  var queue = [];        /* {cat, run} 按到达顺序，释放时 far-flora 优先 */
  var releasing = false;

  function gateGone() {
    try {
      if (window.__TONGQU_LOADED36__) return true;
      var el = document.getElementById('tqLoading36');
      return !el || el.style.opacity === '0';
    } catch (e) { return false; }
  }

  function pump() {
    if (!queue.length) return;
    /* 远景花草先于环境摆件 */
    var idx = 0;
    for (var i = 0; i < queue.length; i++) if (queue[i].cat === 'far-flora') { idx = i; break; }
    var item = queue.splice(idx, 1)[0];
    state.released++;
    state.byCat[item.cat] = state.byCat[item.cat] || { held: 0, released: 0 };
    state.byCat[item.cat].released++;
    try { item.run(); } catch (e) {}
    setTimeout(pump, item.cat === 'far-flora' ? 500 : 250);
  }

  function startRelease() {
    if (releasing) return;
    releasing = true;
    state.releaseAt = Date.now() - state.startedAt;
    pump();
  }

  /* 进镇后释放；18 秒兜底 */
  var iv = setInterval(function () {
    if (gateGone() || Date.now() - state.startedAt > 18000) {
      clearInterval(iv);
      startRelease();
    }
  }, 500);

  function hold(cat, run) {
    state.held++;
    state.byCat[cat] = state.byCat[cat] || { held: 0, released: 0 };
    state.byCat[cat].held++;
    queue.push({ cat: cat, run: run });
    if (releasing) pump();
  }

  /* 拦截 XHR：只延后 send，回调/超时设置都不动 */
  try {
    var origOpen = XMLHttpRequest.prototype.open;
    var origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url) {
      try { this.__tq380cat = category(url); } catch (e) { this.__tq380cat = null; }
      return origOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.send = function () {
      var cat = this.__tq380cat, self = this, args = arguments;
      if (cat && !releasing) {
        hold(cat, function () { origSend.apply(self, args); });
        return;
      }
      return origSend.apply(this, args);
    };
  } catch (e) {}

  /* 拦截 fetch：同样的延后规则（兜底路径） */
  try {
    if (window.fetch) {
      var origFetch = window.fetch;
      window.fetch = function (input) {
        var url = typeof input === 'string' ? input : (input && input.url);
        var cat = category(url), self = this, args = arguments;
        if (cat && !releasing) {
          return new Promise(function (resolve, reject) {
            hold(cat, function () { origFetch.apply(self, args).then(resolve, reject); });
          });
        }
        return origFetch.apply(this, args);
      };
    }
  } catch (e) {}
})();

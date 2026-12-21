/* 童趣小镇 3.7.8 紧急修复：轻量地图 + 点哪走哪
   根因方向：旧地图打开时多层 showMap 包装重建数百按钮 +
   MutationObserver/定时清理反复全量扫描 + 3D 画布在半透明
   面板后继续合成，平板上点地图卡死且地图出不来。
   本层：拦截地图按钮，永不打开旧地图；轻量分页地图一次
   只渲染 24 个地点，开图时隐藏 3D 画布释放合成压力，
   点地点瞬间到达保留。另：点地面主角连续走到那里。 */
(function () {
  'use strict';
  if (window.__TQ378__) return;
  window.__TQ378__ = true;
  var stats = { opens: 0, arrivals: 0, clickTargets: 0, arrivedWalk: 0, lastOpenMs: 0, lastTarget: '' };
  function safe(fn, d) { try { return fn(); } catch (e) { return d; } }
  function $(id) { return document.getElementById(id); }

  /* ---------- 轻量地图 ---------- */
  var places = null, page = 0, query = '', PER = 24, root = null, grid = null, pageInfo = null;
  function collectPlaces() {
    if (places) return places;
    var seen = {}, list = [];
    safe(function () {
      (houseObjs || []).forEach(function (o) {
        if (!o || !o.data || !o.data.house || seen[o.data.id]) return;
        seen[o.data.id] = 1;
        list.push({ id: o.data.id, name: o.data.house, emoji: o.data.emoji || '🏠', obj: o });
      });
    });
    /* 按关卡顺序排（有则用） */
    safe(function () {
      var order = (window.__EPG_LEVELS__ && __EPG_LEVELS__.order) || [];
      var idx = {}; order.forEach(function (id, i) { idx[id] = i; });
      list.sort(function (a, b) { return (idx[a.id] == null ? 9999 : idx[a.id]) - (idx[b.id] == null ? 9999 : idx[b.id]); });
    });
    places = list;
    return places;
  }
  function isLocked(id) {
    return safe(function () {
      return !!(window.__EPG_LEVELS__ && __EPG_LEVELS__.isUnlocked && !__EPG_LEVELS__.isUnlocked(id));
    }, false);
  }
  function buildRoot() {
    if (root) return root;
    root = document.createElement('div');
    root.id = 'tqLiteMap378';
    root.style.cssText = 'position:fixed;inset:0;z-index:10100;display:none;background:#e8f7ff;' +
      'font-family:"PingFang SC","Microsoft YaHei",sans-serif;overflow:auto;-webkit-overflow-scrolling:touch';
    root.innerHTML =
      '<div style="max-width:980px;margin:0 auto;padding:64px 14px 28px">' +
      '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
      '<div style="font-size:28px;font-weight:1000;color:#1c5d2e">🗺️ 小镇地图</div>' +
      '<div style="background:#ebfbee;border:3px solid #b2f2bb;border-radius:999px;padding:6px 14px;font-weight:1000;color:#2b8a3e">✨ 点地点，瞬间到达</div>' +
      '<button id="tqLiteClose378" style="margin-left:auto;font-size:20px;font-weight:1000;border:0;border-radius:999px;padding:10px 22px;background:#ff6b6b;color:#fff">✕ 关闭</button></div>' +
      '<div style="display:flex;gap:8px;margin:12px 0;flex-wrap:wrap">' +
      '<input id="tqLiteSearch378" placeholder="🔍 输入地点名字，如 学校 / 超市 / 医院" style="flex:1;min-width:220px;font-size:18px;padding:12px 16px;border-radius:999px;border:3px solid #a5d8ff;outline:none">' +
      '<button data-tq-market="supermarket" style="font-size:18px;font-weight:1000;border:0;border-radius:999px;padding:12px 18px;background:#ffd43b">🛒 大型超市</button>' +
      '<button data-tq-market="market" style="font-size:18px;font-weight:1000;border:0;border-radius:999px;padding:12px 18px;background:#ffa94d">🥬 菜市场</button></div>' +
      '<div id="tqLiteGrid378" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px"></div>' +
      '<div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-top:16px">' +
      '<button id="tqLitePrev378" style="font-size:19px;font-weight:1000;border:0;border-radius:999px;padding:12px 24px;background:#74c0fc;color:#fff">⬅ 上一页</button>' +
      '<div id="tqLitePage378" style="font-size:18px;font-weight:1000;color:#1971c2"></div>' +
      '<button id="tqLiteNext378" style="font-size:19px;font-weight:1000;border:0;border-radius:999px;padding:12px 24px;background:#74c0fc;color:#fff">下一页 ➡</button></div></div>';
    document.body.appendChild(root);
    grid = $('tqLiteGrid378'); pageInfo = $('tqLitePage378');
    $('tqLiteClose378').addEventListener('click', closeLite);
    $('tqLitePrev378').addEventListener('click', function () { if (page > 0) { page--; renderPage(); } });
    $('tqLiteNext378').addEventListener('click', function () { page++; renderPage(); });
    var searchTimer = 0;
    $('tqLiteSearch378').addEventListener('input', function (e) {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { query = e.target.value.trim(); page = 0; renderPage(); }, 160);
    });
    root.addEventListener('click', function (e) {
      var mk = e.target.closest && e.target.closest('[data-tq-market]');
      if (mk) {
        closeLite();
        safe(function () { if (window.TONGQU_MARKET377) TONGQU_MARKET377.open(mk.dataset.tqMarket); });
        stats.arrivals++; stats.lastTarget = mk.dataset.tqMarket;
        return;
      }
      var b = e.target.closest && e.target.closest('[data-tq-place]');
      if (b) teleport(b.dataset.tqPlace);
    });
    return root;
  }
  function renderPage() {
    var list = collectPlaces().filter(function (p) { return !query || p.name.indexOf(query) >= 0; });
    var pages = Math.max(1, Math.ceil(list.length / PER));
    if (page >= pages) page = pages - 1;
    if (page < 0) page = 0;
    var slice = list.slice(page * PER, page * PER + PER);
    grid.innerHTML = slice.map(function (p) {
      var locked = isLocked(p.id);
      return '<button data-tq-place="' + p.id + '" style="border:3px solid ' + (locked ? '#ced4da' : '#b2f2bb') +
        ';background:' + (locked ? '#f1f3f5' : '#fff') + ';border-radius:18px;padding:14px 6px;cursor:pointer">' +
        '<div style="font-size:34px">' + p.emoji + '</div>' +
        '<div style="font-size:19px;font-weight:1000;color:#212529">' + p.name + (locked ? ' 🔒' : '') + '</div>' +
        '<div style="font-size:14px;color:#2b8a3e;font-weight:800">点我瞬间到达</div></button>';
    }).join('') || '<div style="grid-column:1/-1;text-align:center;font-size:20px;padding:30px">没有找到这个地点，换个名字试试</div>';
    pageInfo.textContent = '第 ' + (page + 1) + ' / ' + pages + ' 页 · 共 ' + list.length + ' 个地点';
    $('tqLitePrev378').style.opacity = page === 0 ? .45 : 1;
    $('tqLiteNext378').style.opacity = page >= pages - 1 ? .45 : 1;
    root.scrollTop = 0;
  }
  function setCanvasVisible(v) {
    safe(function () {
      if (typeof renderer !== 'undefined' && renderer && renderer.domElement)
        renderer.domElement.style.visibility = v ? '' : 'hidden';
    });
  }
  function openLite() {
    var t0 = performance.now();
    buildRoot();
    var old = $('map'); if (old) old.classList.add('hidden');
    cancelWalk();
    renderPage();
    root.style.display = 'block';
    setCanvasVisible(false);
    stats.opens++;
    stats.lastOpenMs = Math.round(performance.now() - t0);
  }
  function closeLite() {
    if (root) root.style.display = 'none';
    setCanvasVisible(true);
  }
  function teleport(id) {
    var p = collectPlaces().filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    closeLite();
    var locked = isLocked(id);
    safe(function () {
      if (typeof mode !== 'undefined' && mode === 'indoor') {
        mode = 'town'; current = null;
        if (typeof room !== 'undefined' && room) room.visible = false;
        if (typeof town !== 'undefined' && town) town.visible = true;
        var panel = $('panel'); if (panel) panel.classList.add('hidden');
        if (typeof layoutScene === 'function') layoutScene();
      }
    });
    safe(function () { moveTarget = null; });
    safe(function () { if (window.TONGQU_GUIDE375 && TONGQU_GUIDE375.clear) TONGQU_GUIDE375.clear(); });
    var done = false;
    safe(function () {
      if (typeof save !== 'undefined' && save) save.travelMode = 'door';
      try {
        if (window.__BIG_TOWN__ && __BIG_TOWN__.goToBuilding) {
          __BIG_TOWN__.goToBuilding(p.obj.data, { enter: !locked, viaMap: true, walkAnyway: true });
          done = true;
        }
      } finally {
        if (typeof save !== 'undefined' && save) save.travelMode = 'walk';
      }
    });
    if (!done) safe(function () {
      hero.position.set(p.obj.doorWorld.x, 0, p.obj.doorWorld.z + 1.35);
      heroAngle = Math.PI;
    });
    stats.arrivals++; stats.lastTarget = p.name;
    safe(function () { if (typeof toast === 'function') toast('✨ 瞬间到达' + p.name + '门口啦！' + (locked ? '🔒 还没解锁' : '')); });
  }
  /* 真因修复：实测 elementFromPoint(地图按钮中心)=CANVAS，
     #top 被某层样式设成 opacity:0/pointer-events:none/height:0，
     按钮看得见却点不到，点地图实际点到 3D 画布。强制顶栏可点。 */
  function fixTopBar() {
    safe(function () {
      var top = $('top');
      if (top) {
        top.style.setProperty('opacity', '1', 'important');
        top.style.setProperty('pointer-events', 'auto', 'important');
        top.style.setProperty('height', 'auto', 'important');
        top.style.setProperty('overflow', 'visible', 'important');
        top.style.setProperty('z-index', '10065', 'important');
      }
      var b = $('mapBtn');
      if (b) {
        b.style.setProperty('pointer-events', 'auto', 'important');
        b.style.setProperty('position', 'relative', 'important');
        b.style.setProperty('z-index', '10066', 'important');
      }
    });
  }
  fixTopBar();
  setTimeout(fixTopBar, 800);
  setTimeout(fixTopBar, 2500);
  setInterval(fixTopBar, 4000);
  /* 拦截地图按钮：旧地图永不打开 */
  ['pointerdown', 'click'].forEach(function (type) {
    window.addEventListener(type, function (e) {
      var t = e.target;
      if (!t || !t.closest || !t.closest('#mapBtn')) return;
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (type === 'click') openLite();
    }, true);
  });
  /* 其它代码调 showMap 也走轻量地图（等旧包装装完后覆盖） */
  function overrideShowMap() { safe(function () { showMap = openLite; }); }
  setTimeout(overrideShowMap, 600);
  setTimeout(overrideShowMap, 2000);

  /* ---------- 点哪走哪：点地面连续走到那里 ---------- */
  var walkTarget = null, marker = null, stuckAt = 0, lastPos = null;
  function cancelWalk() {
    walkTarget = null;
    if (marker) { safe(function () { marker.parent && marker.parent.remove(marker); }); marker = null; }
  }
  function showMarker(x, z) {
    safe(function () {
      if (typeof THREE === 'undefined' || typeof scene === 'undefined') return;
      if (!marker) {
        marker = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.58, 28),
          new THREE.MeshBasicMaterial({ color: 0x2b8a3e, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
        marker.rotation.x = -Math.PI / 2;
      }
      marker.position.set(x, 0.06, z);
      if (!marker.parent) scene.add(marker);
    });
  }
  function groundPoint(e) {
    return safe(function () {
      var r = renderer.domElement.getBoundingClientRect();
      var v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1,
                                -((e.clientY - r.top) / r.height) * 2 + 1);
      var ray = new THREE.Raycaster();
      ray.setFromCamera(v, camera);
      var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      var hit = new THREE.Vector3();
      return ray.ray.intersectPlane(plane, hit) ? hit : null;
    }, null);
  }
  var downInfo = null;
  function isGroundTapTarget(e) {
    if (!e.target) return false;
    if (e.target.tagName === 'CANVAS') return true;
    /* 互动提示 chip 等透明覆盖层盖在画布上，点它也算点地面 */
    if (e.target.id === 'tqInteractChip' || e.target.id === 'scene') return true;
    return false;
  }
  window.addEventListener('pointerdown', function (e) {
    if (!isGroundTapTarget(e)) { downInfo = null; return; }
    downInfo = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
  }, true);
  window.addEventListener('pointerup', function (e) {
    if (!downInfo || e.pointerId !== downInfo.id) return;
    var dx = e.clientX - downInfo.x, dy = e.clientY - downInfo.y;
    var dt = Date.now() - downInfo.t;
    downInfo = null;
    if (dx * dx + dy * dy > 144 || dt > 2500) return; /* 拖动转视角，不走 */
    if (!isGroundTapTarget(e)) return;
    if (root && root.style.display === 'block') return;
    var m = safe(function () { return mode; }, 'town');
    if (m !== 'town' && m !== 'indoor') return;
    if (safe(function () { return !!(window.TONGQU_VEHICLES36 && TONGQU_VEHICLES36.state().driving); }, false)) return;
    var hit = groundPoint(e);
    if (!hit) return;
    var maxDist = m === 'indoor' ? 14 : 90;
    var d = Math.hypot(hit.x - hero.position.x, hit.z - hero.position.z);
    if (d < 0.5 || d > maxDist) return;
    if (m === 'indoor') {
      hit.x = Math.max(-6, Math.min(6, hit.x));
      hit.z = Math.max(-3.1, Math.min(3.9, hit.z));
    } else {
      hit.x = Math.max(-95, Math.min(95, hit.x));
      hit.z = Math.max(-30, Math.min(125, hit.z));
    }
    walkTarget = { x: hit.x, z: hit.z };
    stuckAt = Date.now(); lastPos = { x: hero.position.x, z: hero.position.z };
    showMarker(hit.x, hit.z);
    stats.clickTargets++;
    safe(function () { moveTarget = null; });
  }, true);
  /* 摇杆/键盘接管时取消点走 */
  window.addEventListener('keydown', function (e) {
    if (/^[wasdWASD]$/.test(e.key) || e.key.indexOf('Arrow') === 0) cancelWalk();
  }, true);
  document.addEventListener('pointerdown', function (e) {
    if (e.target && e.target.closest && e.target.closest('#joy,#joystick,.joystick,[id*="joy" i]')) cancelWalk();
  }, true);

  var lastT = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    var dt = Math.min((now - lastT) / 1000, 0.12);
    lastT = now;
    if (marker) {
      var s = 1 + Math.sin(now / 180) * 0.18;
      marker.scale.set(s, s, 1);
    }
    if (!walkTarget) return;
    var m = safe(function () { return mode; }, 'town');
    if (m !== 'town' && m !== 'indoor') { cancelWalk(); return; }
    safe(function () {
      var dx = walkTarget.x - hero.position.x, dz = walkTarget.z - hero.position.z;
      var dist = Math.hypot(dx, dz);
      if (dist < 0.35) {
        cancelWalk(); stats.arrivedWalk++;
        moving = false;
        return;
      }
      var speed = safe(function () { return runToggle ? 7.5 : 5.2; }, 5.2);
      var step = Math.min(dist, speed * dt);
      var nx = hero.position.x + dx / dist * step;
      var nz = hero.position.z + dz / dist * step;
      var blocked = function (x, z) {
        return safe(function () {
          return !!(window.TONGQU_COLLISION36 && TONGQU_COLLISION36.testBlocked &&
                    TONGQU_COLLISION36.testBlocked(hero.position.x, hero.position.z, x, z));
        }, false);
      };
      if (m === 'town' && blocked(nx, nz)) {
        if (!blocked(nx, hero.position.z)) nz = hero.position.z;
        else if (!blocked(hero.position.x, nz)) nx = hero.position.x;
        else { nx = hero.position.x; nz = hero.position.z; }
      }
      hero.position.x = nx; hero.position.z = nz;
      var want = Math.atan2(dx, dz);
      var diff = want - heroAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      heroAngle += diff * Math.min(1, dt * 10);
      hero.rotation.y = heroAngle;
      moving = true;
      walkPhase += dt * 10;
      moveTarget = null;
      /* 卡住检测：1.6 秒几乎没动就停下，别原地踏步 */
      if (lastPos && Math.hypot(hero.position.x - lastPos.x, hero.position.z - lastPos.z) > 0.4) {
        lastPos = { x: hero.position.x, z: hero.position.z };
        stuckAt = Date.now();
      } else if (Date.now() - stuckAt > 5000) {
        cancelWalk(); moving = false;
        if (typeof toast === 'function') toast('前面过不去，换个地方点一点吧');
      }
    });
  }
  requestAnimationFrame(tick);

  window.TONGQU_MAP378 = {
    open: openLite, close: closeLite, teleport: teleport,
    walkTo: function (x, z) { walkTarget = { x: x, z: z }; showMarker(x, z); stats.clickTargets++; },
    state: function () {
      return {
        version: '3.7.8-lite-map-clickwalk',
        opens: stats.opens, arrivals: stats.arrivals, lastOpenMs: stats.lastOpenMs,
        lastTarget: stats.lastTarget, clickTargets: stats.clickTargets,
        arrivedWalk: stats.arrivedWalk,
        walkTarget: walkTarget ? { x: +walkTarget.x.toFixed(1), z: +walkTarget.z.toFixed(1) } : null,
        liteVisible: !!(root && root.style.display === 'block'),
        liteButtons: root ? root.querySelectorAll('[data-tq-place]').length : 0,
        places: collectPlaces().length,
        oldMapHidden: !($('map')) || $('map').classList.contains('hidden'),
        hero: safe(function () { return { x: +hero.position.x.toFixed(1), z: +hero.position.z.toFixed(1) }; }, null)
      };
    }
  };
})();

/* 童趣小镇 3.7.7 集成修复层（审计 AUDIT-377 P0）
   1) 车辆互动优先：靠近车辆点「互动」上车、驾驶中点「互动」下车，
      赶在动作菜单补丁之前拦截；不在车边时照常开动作菜单。
   2) 界面互斥：地图/超市/模式/好友/语速/安全警报/商店面板/动作菜单
      同一时间只露一层（低优先级 visibility 隐藏，不破坏各自状态）。
   3) 室内结构化摆设：给逐店摆货加货架/衣架/花架/柜台结构，
      服装店加衣架横杆+试衣间帘，花店加阶梯花架，不再 6 件贴墙悬空。
   注入顺序：NPC/超市补丁之后、地图补丁之前。 */
(function () {
  'use strict';
  var state = { boarded: 0, exited: 0, mutexHidden: 0, structRoom: '', structBuilt: 0, nearVehicle: null };

  /* ---------- 1) 车辆上/下车优先 ---------- */
  var VEH_IDS = ['police', 'fire', 'ambulance', 'bus', 'schoolbus', 'taxi', 'car',
    'truck', 'sprinkler', 'garbage', 'bicycle', 'ebike', 'tricycle', 'train'];
  function nearestVehicle() {
    try {
      if (!window.TONGQU_VEHICLES36 || typeof hero === 'undefined' || !hero) return null;
      var best = null, bd = 1e9;
      VEH_IDS.forEach(function (id) {
        var v = TONGQU_VEHICLES36.get(id);
        if (!v || !v.group) return;
        var d = Math.hypot(hero.position.x - v.group.position.x,
                           hero.position.z - v.group.position.z);
        if (d < bd) { bd = d; best = { id: id, name: v.name, dist: d }; }
      });
      return best;
    } catch (e) { return null; }
  }
  var lastActAt = 0;
  function onActCapture(e) {
    var t = e.target;
    if (!t || !t.closest || !t.closest('#tqPadAct')) return;
    if (!window.TONGQU_VEHICLES36) return;
    var now = performance.now();
    var driving = null;
    try { driving = TONGQU_VEHICLES36.state().driving; } catch (err) {}
    var near = driving ? null : nearestVehicle();
    if (!driving && !(near && near.dist < 4.6)) return; /* 不在车边：放行动作菜单 */
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (now - lastActAt < 450) return; /* pointerdown+touchstart 双发去重 */
    lastActAt = now;
    var menu = document.getElementById('tqActionMenu35');
    if (menu) menu.style.display = 'none';
    if (driving) { if (TONGQU_VEHICLES36.exit()) state.exited++; }
    else if (TONGQU_VEHICLES36.drive(near.id)) state.boarded++;
  }
  window.addEventListener('pointerdown', onActCapture, true);
  window.addEventListener('touchstart', onActCapture, { capture: true, passive: false });

  /* 互动按钮文案随状态变：上车/下车/互动，孩子一眼看懂 */
  var lastLabel = '';
  function paintActLabel() {
    var b = document.getElementById('tqPadAct');
    if (!b) return;
    var driving = null;
    try { driving = window.TONGQU_VEHICLES36 && TONGQU_VEHICLES36.state().driving; } catch (e) {}
    var near = driving ? null : nearestVehicle();
    state.nearVehicle = near && near.dist < 4.6 ? near.id : null;
    var label = driving ? '🚪<br>下车' : (state.nearVehicle ? '🚗<br>上车' : '✋<br>互动');
    if (label !== lastLabel) { lastLabel = label; b.innerHTML = label; }
  }

  /* ---------- 2) 界面互斥 ---------- */
  /* [选择器, 优先级(大=先露), 名称] */
  var PANELS = [
    ['#tqmModal', 90, 'market'],
    ['#modeModal', 80, 'mode'],
    ['#map', 70, 'map'],
    ['#friendModal', 60, 'friend'],
    ['#speedModal', 60, 'speed'],
    ['#aqSafetyAlert', 40, 'safety'],
    ['#tqShopPanel36', 30, 'shop'],
    ['#tqActionMenu35', 20, 'action']
  ];
  function isShown(el) {
    if (!el) return false;
    if (el.classList && el.classList.contains('hidden')) return false;
    var cs = getComputedStyle(el);
    if (cs.display === 'none') return false;
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  var visiblePanels = [];
  function mutexTick() {
    var shown = [];
    PANELS.forEach(function (p) {
      var el = document.querySelector(p[0]);
      if (isShown(el)) shown.push({ el: el, pri: p[1], name: p[2] });
    });
    shown.sort(function (a, b) { return b.pri - a.pri; });
    visiblePanels = shown.length ? [shown[0].name] : [];
    shown.forEach(function (s, i) {
      if (i === 0) {
        if (s.el.dataset.tq377Hidden) { s.el.style.visibility = ''; delete s.el.dataset.tq377Hidden; }
      } else if (!s.el.dataset.tq377Hidden) {
        s.el.dataset.tq377Hidden = '1';
        s.el.style.visibility = 'hidden';
        state.mutexHidden++;
      }
    });
    /* 大面板打开时收起引导大手/标签与商店入口，避免压住摇杆与面板 */
    var bigOpen = shown.length && shown[0].pri >= 60;
    ['#tqGuideHand36', '#tqGuideLabel36'].forEach(function (sel) {
      var el = document.querySelector(sel);
      if (!el) return;
      if (bigOpen) { el.dataset.tq377Hidden = '1'; el.style.visibility = 'hidden'; }
      else if (el.dataset.tq377Hidden) { el.style.visibility = ''; delete el.dataset.tq377Hidden; }
    });
  }

  /* ---------- 3) 室内结构化摆设 ---------- */
  function mat(c, r) {
    return new THREE.MeshStandardMaterial({ color: c, roughness: r == null ? 0.7 : r });
  }
  function bx(g, w, h, d, c, x, y, z) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }
  function cyl(g, r, h, c, x, y, z, rz) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 14), mat(c, 0.45));
    m.position.set(x, y, z); if (rz) m.rotation.z = rz; m.castShadow = true; g.add(m); return m;
  }
  /* 一侧货架：立柱+3 层板+背板，货品摆在层板前 */
  function shelfUnit(g, x, side, color) {
    bx(g, 0.12, 2.5, 0.12, color, x, 1.25, -3.9);
    bx(g, 0.12, 2.5, 0.12, color, x, 1.25, 1.6);
    bx(g, 0.08, 2.5, 5.6, 0xfff4e6, x + side * 0.42, 1.25, -1.15);
    [0.25, 1.05, 1.85, 2.42].forEach(function (y) {
      bx(g, 0.85, 0.09, 5.6, color, x + side * 0.05, y, -1.15);
    });
  }
  function buildStruct(id) {
    if (typeof room === 'undefined' || !room || typeof THREE === 'undefined') return;
    var old = room.getObjectByName('tqGoods377_struct');
    if (old && old.parent) old.parent.remove(old);
    var g = new THREE.Group();
    g.name = 'tqGoods377_struct';
    var isClothes = /clothes|laundry/.test(id);
    var isFlower = /flower|park|orchard/.test(id);
    var isFood = /bakery|cake|restaurant|fastfood|milktea|icecream|breakfast|dumpling|shop|market|vegetables|fruits/.test(id);
    var color = isClothes ? 0xff8fab : isFlower ? 0x51cf66 : isFood ? 0xffa94d : 0x74c0fc;
    if (isClothes) {
      /* 两侧衣架：横杆+立柱+衣架小钩，中间试衣间帘 */
      [-1, 1].forEach(function (side) {
        var x = side * 5.9;
        cyl(g, 0.05, 5.4, 0x868e96, x, 1.95, -1.15, 0).rotation.x = Math.PI / 2;
        cyl(g, 0.05, 1.95, 0x868e96, x, 0.98, -3.8);
        cyl(g, 0.05, 1.95, 0x868e96, x, 0.98, 1.5);
        bx(g, 0.7, 0.08, 0.5, color, x, 0.04, -3.8);
        bx(g, 0.7, 0.08, 0.5, color, x, 0.04, 1.5);
        for (var i = 0; i < 7; i++) {
          var hz = -3.5 + i * 0.78;
          cyl(g, 0.02, 0.3, 0xffd43b, x, 1.78, hz);
          bx(g, 0.05, 0.05, 0.5, 0xffd43b, x, 1.62, hz);
        }
        bx(g, 0.8, 0.09, 5.6, color, x - side * 0.1, 0.28, -1.15); /* 鞋架层 */
      });
      /* 试衣间：角落帘子+镜子 */
      bx(g, 1.7, 2.3, 0.08, 0xffc2dd, -5.2, 1.15, 3.4);
      bx(g, 0.08, 2.3, 1.5, 0xffc2dd, -4.4, 1.15, 2.7);
      bx(g, 0.9, 1.8, 0.06, 0xbdefff, 5.9, 1.25, 3.2);
      bx(g, 1.0, 1.9, 0.04, 0xffd43b, 5.95, 1.25, 3.2);
    } else if (isFlower) {
      /* 阶梯花架：三层台阶 */
      [-1, 1].forEach(function (side) {
        [0, 1, 2].forEach(function (tier) {
          bx(g, 0.75, 0.5 + tier * 0.55, 5.6, tier % 2 ? 0xd3f9d8 : 0xb2f2bb,
             side * (5.35 + tier * 0.38), (0.5 + tier * 0.55) / 2, -1.15);
        });
      });
    } else {
      shelfUnit(g, -5.95, -1, color);
      shelfUnit(g, 5.95, 1, color);
    }
    /* 收银/服务柜台（靠门口一侧，不挡白板） */
    if (/shop|store|market|bakery|restaurant|pharmacy|barber|postoffice|bank/.test(id)) {
      bx(g, 2.4, 0.95, 0.8, 0xb08968, 3.6, 0.48, 3.6);
      bx(g, 2.55, 0.1, 0.95, color, 3.6, 1.0, 3.6);
      bx(g, 0.55, 0.4, 0.45, 0x343a40, 3.0, 1.25, 3.6); /* 收银机 */
      bx(g, 0.45, 0.32, 0.04, 0xbdefff, 3.0, 1.32, 3.35);
    }
    room.add(g);
    state.structRoom = id;
    state.structBuilt++;
  }
  var lastRoomId = '';
  function structTick() {
    try {
      var indoor = (typeof mode !== 'undefined' && mode === 'indoor');
      var id = (indoor && typeof current !== 'undefined' && current) ? String(current.id || '') : '';
      if (id && id !== lastRoomId) { lastRoomId = id; buildStruct(id); }
      if (!indoor && lastRoomId) {
        lastRoomId = '';
        if (typeof room !== 'undefined' && room) {
          var old = room.getObjectByName('tqGoods377_struct');
          if (old && old.parent) old.parent.remove(old);
        }
        state.structRoom = '';
      }
    } catch (e) {}
  }

  setInterval(function () { paintActLabel(); mutexTick(); structTick(); }, 300);
  window.TONGQU_FIX377 = {
    state: function () {
      return {
        boarded: state.boarded, exited: state.exited,
        mutexHidden: state.mutexHidden, visiblePanels: visiblePanels.slice(),
        nearVehicle: state.nearVehicle, structRoom: state.structRoom,
        structBuilt: state.structBuilt,
        driving: (function () {
          try { return window.TONGQU_VEHICLES36 ? TONGQU_VEHICLES36.state().driving : null; }
          catch (e) { return null; }
        })()
      };
    },
    nearestVehicle: nearestVehicle,
    buildStruct: buildStruct
  };
})();

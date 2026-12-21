/* 童趣小镇 3.7.7 子任务D：大型超市 + 菜市场现实玩法补丁
 * 超市：货架分区(食品/饮料/日用品/生鲜) → 推购物车选购放车 → 收银台排队
 *       → 逐件扫码 → 给乐币找零 → 小票 → 装袋。
 * 菜市场：摊位分区(蔬菜/水果/肉/水产/干货)，摊主各穿不同衣服+围裙，
 *       选菜 → 电子秤称重计价 → 礼貌讨价还价 → 付款找零 → 摊主装袋。
 * 集成：三页 </body> 前注入本文件（见 apply_patch.py / 集成说明.md）。
 * 乐币走 TONGQU_JOBS.walletGet/walletSpend（带流水账），无则回退 save.coins，
 * 独立预览页用本地演示钱包。3D 只按需加载已有 814 物品 GLB（购物车/篮子），
 * 不新增几何物品；界面 DOM 懒构建，关闭即隐藏，无逐帧开销。
 */
(function () {
'use strict';

/* ================= 数据 ================= */
function P(id, zh, en, emoji, price, slug) { return { id: id, zh: zh, en: en, emoji: emoji, price: price, slug: slug || null }; }

var SUPERMARKET = {
  name: '童趣大超市', icon: '🛒',
  zones: [
    { id: 'food', name: '食品区', icon: '🍞', color: '#f76707', bg: '#fff4e6', items: [
      P('bread', '面包', 'bread', '🍞', 3, 'bread'), P('bun', '包子', 'bun', '🥟', 2, 'bun'),
      P('cake', '蛋糕', 'cake', '🍰', 6, 'cake'), P('cookie', '饼干', 'cookie', '🍪', 4, 'cookie'),
      P('candy', '糖果', 'candy', '🍬', 2, 'candy'), P('chocolate', '巧克力', 'chocolate', '🍫', 5, 'chocolate'),
      P('cereal', '麦片', 'cereal', '🥣', 7, 'cereal_box'), P('noodles', '面条', 'noodles', '🍜', 4, 'noodles') ] },
    { id: 'drink', name: '饮料区', icon: '🧃', color: '#1971c2', bg: '#e7f5ff', items: [
      P('milk', '牛奶', 'milk', '🥛', 4, 'milk'), P('juice', '果汁', 'juice', '🧃', 3, 'juice'),
      P('juicebox', '盒装果汁', 'juice box', '🧃', 3, 'juice_box'), P('water', '矿泉水', 'water', '💧', 2, 'water_bottle'),
      P('soda', '汽水', 'soda', '🥤', 3, 'soda_can'), P('tea', '茶', 'tea', '🍵', 5, 'tea') ] },
    { id: 'daily', name: '日用品区', icon: '🧴', color: '#7048e8', bg: '#f3f0ff', items: [
      P('soap', '香皂', 'soap', '🧼', 3, 'soap'), P('shampoo', '洗发水', 'shampoo', '🧴', 8, 'shampoo'),
      P('toothbrush', '牙刷', 'toothbrush', '🪥', 4, 'toothbrush'), P('toothpaste', '牙膏', 'toothpaste', '🦷', 4, 'toothpaste'),
      P('towel', '毛巾', 'towel', '🧺', 6, 'towel'), P('tissue', '卫生纸', 'tissue', '🧻', 5, 'toilet_paper') ] },
    { id: 'fresh', name: '生鲜区', icon: '🥬', color: '#2b8a3e', bg: '#ebfbee', items: [
      P('apple', '苹果', 'apple', '🍎', 3, 'apple'), P('orange', '橙子', 'orange', '🍊', 3, 'orange'),
      P('egg', '鸡蛋一盒', 'eggs', '🥚', 5, 'egg'), P('cheese', '奶酪', 'cheese', '🧀', 7, 'cheese'),
      P('tomato', '西红柿', 'tomato', '🍅', 2, 'tomato'), P('carrot', '胡萝卜', 'carrot', '🥕', 2, 'carrot') ] }
  ],
  cashier: { name: '收银员小梅姐姐', skin: '#ffd9b3', hair: '#3b2a20', hairStyle: 'bun',
             shirt: '#0ca678', apron: '#fd7e14', hat: null, glasses: false }
};
var QUEUE_CUSTOMERS = [
  { name: '黄衣阿姨', skin: '#ffcf9f', hair: '#222', hairStyle: 'ponytail', shirt: '#fab005', apron: null, hat: null, glasses: false },
  { name: '蓝衣爷爷', skin: '#f2c79b', hair: '#e9ecef', hairStyle: 'short', shirt: '#4dabf7', apron: null, hat: 'cap:#1971c2', glasses: true }
];

var MARKET = {
  name: '童趣菜市场', icon: '🥬',
  stalls: [
    { id: 'veg', name: '蔬菜摊', icon: '🥬', color: '#2b8a3e', bg: '#ebfbee',
      owner: { name: '王奶奶', skin: '#f2c79b', hair: '#e9ecef', hairStyle: 'greybun', shirt: '#51cf66', apron: '#1e6b2e', hat: null, glasses: false },
      hello: '小朋友，蔬菜都是早上刚摘的，新鲜着呢！',
      items: [ P('m_tomato', '西红柿', 'tomato', '🍅', 4, 'tomato'), P('m_carrot', '胡萝卜', 'carrot', '🥕', 3, 'carrot'),
               P('m_potato', '土豆', 'potato', '🥔', 2, 'potato'), P('m_corn', '玉米', 'corn', '🌽', 3, 'corn'),
               P('m_cucumber', '黄瓜', 'cucumber', '🥒', 3, 'cucumber'), P('m_mushroom', '蘑菇', 'mushroom', '🍄', 8, 'mushroom') ] },
    { id: 'fruit', name: '水果摊', icon: '🍎', color: '#e84393', bg: '#fff0f6',
      owner: { name: '李阿姨', skin: '#ffd9b3', hair: '#3b2a20', hairStyle: 'ponytail', shirt: '#ff8fab', apron: '#c2255c', hat: 'straw', glasses: false },
      hello: '来看看水果吧，又甜又香，可以先闻一闻哦！',
      items: [ P('m_apple', '苹果', 'apple', '🍎', 6, 'apple'), P('m_orange', '橙子', 'orange', '🍊', 5, 'orange'),
               P('m_strawberry', '草莓', 'strawberry', '🍓', 12, 'strawberry'), P('m_watermelon', '西瓜', 'watermelon', '🍉', 3, 'watermelon'),
               P('m_mango', '芒果', 'mango', '🥭', 9, 'mango'), P('m_pear', '梨', 'pear', '🍐', 5, 'pear') ] },
    { id: 'meat', name: '肉摊', icon: '🍗', color: '#e03131', bg: '#fff5f5',
      owner: { name: '张叔叔', skin: '#e8b98a', hair: '#222', hairStyle: 'short', shirt: '#f8f9fa', apron: '#c92a2a', hat: 'cap:#e03131', glasses: false },
      hello: '肉都很新鲜，买回家让爸爸妈妈做红烧肉！',
      items: [ P('m_pork', '猪肉', 'pork', '🥩', 14, null), P('m_beef', '牛肉', 'beef', '🥩', 22, null),
               P('m_chicken', '鸡腿', 'chicken', '🍗', 10, 'chicken'), P('m_ribs', '排骨', 'ribs', '🍖', 16, null),
               P('m_egg', '土鸡蛋', 'eggs', '🥚', 6, 'egg'), P('m_lamb', '羊肉', 'lamb', '🍖', 20, null) ] },
    { id: 'seafood', name: '水产摊', icon: '🐟', color: '#1971c2', bg: '#e7f5ff',
      owner: { name: '陈叔叔', skin: '#d9a06b', hair: '#222', hairStyle: 'short', shirt: '#4dabf7', apron: '#1864ab', hat: 'cap:#1971c2', glasses: true },
      hello: '鱼虾都是活的，看，螃蟹还在吐泡泡呢！',
      items: [ P('m_fish', '鲫鱼', 'fish', '🐟', 12, 'fish'), P('m_shrimp', '大虾', 'shrimp', '🦐', 18, null),
               P('m_crab', '螃蟹', 'crab', '🦀', 20, 'crab'), P('m_squid', '鱿鱼', 'squid', '🦑', 14, null),
               P('m_shell', '贝类', 'shellfish', '🐚', 10, null), P('m_seafish', '带鱼', 'ribbonfish', '🐠', 15, null) ] },
    { id: 'dry', name: '干货摊', icon: '🍯', color: '#a16207', bg: '#fef9e7',
      owner: { name: '刘爷爷', skin: '#f2c79b', hair: '#dee2e6', hairStyle: 'short', shirt: '#b08968', apron: '#7f5539', hat: null, glasses: true },
      hello: '干货能放很久，蜂蜜是山里的小蜜蜂采的哦。',
      items: [ P('m_rice', '大米', 'rice', '🍚', 3, 'rice'), P('m_honey', '蜂蜜', 'honey', '🍯', 12, 'honey'),
               P('m_sugar', '白糖', 'sugar', '🧂', 4, 'sugar'), P('m_tea', '茶叶', 'tea', '🍵', 10, 'tea'),
               P('m_drymushroom', '干香菇', 'dried mushroom', '🍄', 16, 'mushroom'), P('m_dates', '红枣', 'red dates', '🔴', 9, null) ] }
  ]
};
var WEIGHTS = [ { jin: 0.5, label: '半斤' }, { jin: 1, label: '1 斤' }, { jin: 2, label: '2 斤' } ];

/* ================= 纯逻辑（可单测） ================= */
function allSupermarketItems() {
  var out = [];
  SUPERMARKET.zones.forEach(function (z) { z.items.forEach(function (it) { out.push(it); }); });
  return out;
}
function findItem(id) {
  var pool = allSupermarketItems();
  MARKET.stalls.forEach(function (s) { s.items.forEach(function (it) { pool.push(it); }); });
  for (var i = 0; i < pool.length; i++) if (pool[i].id === id) return pool[i];
  return null;
}
function createCart() { return { lines: [] }; } // lines: {id, qty}
function cartAdd(cart, id, qty) {
  qty = qty == null ? 1 : qty;
  var line = null;
  cart.lines.forEach(function (l) { if (l.id === id) line = l; });
  if (line) line.qty += qty; else if (qty > 0) cart.lines.push({ id: id, qty: qty });
  if (line && line.qty <= 0) cart.lines = cart.lines.filter(function (l) { return l.id !== id; });
  return cart;
}
function cartSetQty(cart, id, qty) {
  cart.lines = cart.lines.filter(function (l) { return l.id !== id; });
  if (qty > 0) cart.lines.push({ id: id, qty: qty });
  return cart;
}
function cartDetailed(cart) {
  return cart.lines.map(function (l) {
    var it = findItem(l.id);
    return { id: l.id, item: it, qty: l.qty, subtotal: it ? it.price * l.qty : 0 };
  }).filter(function (l) { return l.item; });
}
function cartTotal(cart) { return cartDetailed(cart).reduce(function (s, l) { return s + l.subtotal; }, 0); }
function cartCount(cart) { return cart.lines.reduce(function (s, l) { return s + l.qty; }, 0); }

/* 称重计价：每斤价 × 斤数，乐币取整数（四舍五入），至少 1 乐币 */
function weighPrice(pricePerJin, jin) { return Math.max(1, Math.round(pricePerJin * jin)); }

/* 讨价还价（儿童友好、确定性规则）：
 * 礼貌问价：总价≥20 少3，≥10 少2，≥5 少1，<5 不少价但送小葱；
 * 再问一次：不能再少，送香菜；不礼貌：不降价，提醒有礼貌地说话。 */
function bargainQuote(total, polite, timesAsked) {
  if (!polite) return { discount: 0, gift: '', final: total,
    say: '哎呀，有礼貌地说话，我才开心呀。你说“请问能便宜一点吗，谢谢”，我听听？' };
  if (timesAsked >= 1) return { discount: 0, gift: '一小把香菜', final: total,
    say: '真的不能再少啦，不过我送你一小把香菜，回家撒在汤里可香了！' };
  var d = total >= 20 ? 3 : total >= 10 ? 2 : total >= 5 ? 1 : 0;
  if (d === 0) return { discount: 0, gift: '一根小葱', final: total,
    say: '你真有礼貌！这个已经很便宜啦，我送你一根小葱吧。' };
  return { discount: d, gift: '', final: total - d,
    say: '你真有礼貌！好吧，少 ' + d + ' 乐币，' + (total - d) + ' 乐币卖给你。' };
}

/* 付款面额选项：正好付清 + 10/20/50/100（去重排序，至少含正好） */
function payOptions(total) {
  var set = [total, 10, 20, 50, 100].filter(function (v, i, a) { return v > 0 && a.indexOf(v) === i; });
  return set.sort(function (a, b) { return a - b; });
}
/* 找零拆分（给孩子看：几张/几个乐币） */
function changeBreakdown(change) {
  var denoms = [50, 20, 10, 5, 2, 1], out = [], left = change;
  denoms.forEach(function (d) { while (left >= d) { out.push(d); left -= d; } });
  return out;
}
/* 结账核心：wallet = {get(), spend(n,label)->bool}，失败绝不扣款 */
function checkout(wallet, total, pay, label) {
  if (total <= 0) return { ok: false, reason: 'empty', say: '购物车是空的，先选几样东西吧！' };
  var balance = wallet.get();
  if (balance < total) return { ok: false, reason: 'insufficient', balance: balance, short: total - balance,
    say: '乐币不够啦：要 ' + total + ' 乐币，你有 ' + balance + ' 乐币，还差 ' + (total - balance) + '。可以放回一样东西，或去学习、打工赚乐币。' };
  if (pay < total) return { ok: false, reason: 'payLess', short: total - pay,
    say: '给的乐币还不够哦，还差 ' + (total - pay) + ' 乐币。' };
  if (!wallet.spend(total, label || '购物')) return { ok: false, reason: 'spendFailed', say: '付款没成功，再试一次吧。' };
  return { ok: true, total: total, pay: pay, change: pay - total,
           changeCoins: changeBreakdown(pay - total), balanceAfter: wallet.get() };
}
function makeReceipt(shopName, lines, total, pay, change) {
  // lines: [{name, detail, subtotal}]
  var rows = lines.map(function (l) { return l.name + (l.detail ? '（' + l.detail + '）' : '') + '　' + l.subtotal + ' 乐币'; });
  return { shop: shopName, rows: rows, total: total, pay: pay, change: change,
           text: shopName + '小票\n' + rows.join('\n') + '\n一共 ' + total + ' 乐币\n付了 ' + pay + ' 乐币\n找零 ' + change + ' 乐币\n谢谢惠顾，欢迎再来！' };
}

var CORE = { SUPERMARKET: SUPERMARKET, MARKET: MARKET, WEIGHTS: WEIGHTS,
  findItem: findItem, createCart: createCart, cartAdd: cartAdd, cartSetQty: cartSetQty,
  cartDetailed: cartDetailed, cartTotal: cartTotal, cartCount: cartCount,
  weighPrice: weighPrice, bargainQuote: bargainQuote, payOptions: payOptions,
  changeBreakdown: changeBreakdown, checkout: checkout, makeReceipt: makeReceipt };
if (typeof module !== 'undefined' && module.exports) module.exports = CORE;
if (typeof window !== 'undefined') window.TONGQU_MARKET377_CORE = CORE;
if (typeof document === 'undefined') return; // Node 单测到此为止

/* ================= 钱包适配 ================= */
var LANG = /japanese|日语/.test(location.pathname + document.title) ? 'ja'
         : /hanzi|汉字/.test(location.pathname + document.title) ? 'zh' : 'en';
var wallet = {
  mode: 'preview',
  get: function () {
    try { if (window.TONGQU_JOBS && TONGQU_JOBS.walletGet) { wallet.mode = 'jobs'; return TONGQU_JOBS.walletGet(); } } catch (e) {}
    try { if (typeof save !== 'undefined' && typeof save.coins === 'number') { wallet.mode = 'save'; return save.coins; } } catch (e) {}
    wallet.mode = 'preview';
    try { var w = JSON.parse(localStorage.getItem('tq377-market-preview') || '{"coins":50}'); return w.coins; } catch (e) { return 50; }
  },
  spend: function (n, label) {
    try {
      if (window.TONGQU_JOBS && TONGQU_JOBS.walletSpend) {
        return !!TONGQU_JOBS.walletSpend(n, label,
          'tq377market-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7));
      }
    } catch (e) {}
    try {
      if (typeof save !== 'undefined' && typeof save.coins === 'number') {
        if (save.coins < n) return false;
        save.coins -= n;
        if (typeof persist === 'function') persist();
        if (typeof updateScore === 'function') updateScore();
        return true;
      }
    } catch (e) {}
    try {
      var w = JSON.parse(localStorage.getItem('tq377-market-preview') || '{"coins":50}');
      if (w.coins < n) return false;
      w.coins -= n; localStorage.setItem('tq377-market-preview', JSON.stringify(w));
      return true;
    } catch (e) { return false; }
  },
  /* 仅预览页演示用：给演示钱包加乐币（真实游戏里 jobs/save 模式下拒绝） */
  demoAdd: function (n) {
    wallet.get();
    if (wallet.mode !== 'preview') return false;
    try {
      var w = JSON.parse(localStorage.getItem('tq377-market-preview') || '{"coins":50}');
      w.coins = Math.max(0, w.coins + n);
      localStorage.setItem('tq377-market-preview', JSON.stringify(w));
      return true;
    } catch (e) { return false; }
  }
};
function bagLoad() {
  try { return JSON.parse(localStorage.getItem('tongqu377-market-bag-' + LANG) || '[]'); } catch (e) { return []; }
}
function bagSave(list) {
  try { localStorage.setItem('tongqu377-market-bag-' + LANG, JSON.stringify(list.slice(-100))); } catch (e) {}
}

/* ================= 声音（复用游戏统一音频，缺失静默） ================= */
var soundOn = true;
function speak(text) {
  if (!soundOn || !text) return;
  try { if (window.TONGQU_AUDIO) TONGQU_AUDIO.enqueue([{ text: text, lang: 'zh-CN' }]); } catch (e) {}
}
function beep(f, t) {
  if (!soundOn) return;
  try { if (window.TONGQU_AUDIO) TONGQU_AUDIO.tone(f || 880, t || 0.12, 'triangle'); } catch (e) {}
}

/* ================= 人物小像（摊主/收银员/顾客，各穿不同衣服+围裙） ================= */
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) {
  return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function personSVG(p, size) {
  size = size || 96;
  var hair = '';
  if (p.hairStyle === 'bun' || p.hairStyle === 'greybun')
    hair = '<circle cx="50" cy="14" r="9" fill="' + p.hair + '"/><path d="M28 38a22 22 0 0 1 44 0l0-6a22 16 0 0 0-44 0z" fill="' + p.hair + '"/>';
  else if (p.hairStyle === 'ponytail')
    hair = '<path d="M70 30q14 22 4 44l-9-3q7-20-1-36z" fill="' + p.hair + '"/><path d="M28 38a22 22 0 0 1 44 0l0-6a22 16 0 0 0-44 0z" fill="' + p.hair + '"/>';
  else hair = '<path d="M28 36a22 22 0 0 1 44 0l0-4a22 15 0 0 0-44 0z" fill="' + p.hair + '"/>';
  var hat = '';
  if (p.hat === 'straw')
    hat = '<ellipse cx="50" cy="24" rx="34" ry="8" fill="#f6d365"/><path d="M34 24a16 12 0 0 1 32 0z" fill="#f9e08a"/>';
  else if (p.hat && p.hat.indexOf('cap:') === 0) {
    var c = p.hat.slice(4);
    hat = '<path d="M29 30a21 15 0 0 1 42 0z" fill="' + c + '"/><ellipse cx="50" cy="31" rx="27" ry="5" fill="' + c + '"/>';
  }
  var glasses = p.glasses
    ? '<g fill="none" stroke="#495057" stroke-width="2.4"><circle cx="41" cy="42" r="7"/><circle cx="59" cy="42" r="7"/><path d="M48 42h4"/></g>' : '';
  var apron = p.apron
    ? '<path d="M38 74h24l5 46H33z" fill="' + p.apron + '"/>' +
      '<path d="M40 62l4 12M60 62l-4 12" stroke="' + p.apron + '" stroke-width="6"/>' +
      '<rect x="42" y="96" width="16" height="14" rx="3" fill="rgba(255,255,255,.35)"/>' : '';
  return '<svg width="' + size + '" height="' + Math.round(size * 1.24) + '" viewBox="0 0 100 124" aria-label="' + esc(p.name) + '">' +
    '<path d="M24 78q-12 16-6 34l11 2q-3-16 4-28z" fill="' + p.shirt + '"/>' +
    '<path d="M76 78q12 16 6 34l-11 2q3-16-4-28z" fill="' + p.shirt + '"/>' +
    '<circle cx="20" cy="114" r="6" fill="' + p.skin + '"/><circle cx="80" cy="114" r="6" fill="' + p.skin + '"/>' +
    '<path d="M30 66q20-10 40 0l6 54H24z" fill="' + p.shirt + '"/>' + apron +
    '<circle cx="28" cy="44" r="5" fill="' + p.skin + '"/><circle cx="72" cy="44" r="5" fill="' + p.skin + '"/>' +
    '<circle cx="50" cy="42" r="22" fill="' + p.skin + '"/>' + hair + hat +
    '<circle cx="42" cy="43" r="2.6" fill="#343a40"/><circle cx="58" cy="43" r="2.6" fill="#343a40"/>' + glasses +
    '<circle cx="35" cy="51" r="4" fill="#ffa8c5" opacity=".8"/><circle cx="65" cy="51" r="4" fill="#ffa8c5" opacity=".8"/>' +
    '<path d="M43 53q7 6 14 0" fill="none" stroke="#c2255c" stroke-width="2.6" stroke-linecap="round"/></svg>';
}
function scaleSVG(jin, label) {
  var angle = -62 + (jin / 2) * 124;
  return '<svg width="150" height="118" viewBox="0 0 150 118" aria-label="电子秤">' +
    '<ellipse cx="75" cy="26" rx="52" ry="10" fill="#ced4da"/><ellipse cx="75" cy="22" rx="52" ry="10" fill="#e9ecef"/>' +
    '<rect x="42" y="34" width="66" height="62" rx="12" fill="#ffcf3f" stroke="#e0a800" stroke-width="3"/>' +
    '<circle cx="75" cy="64" r="24" fill="#fff"/>' +
    '<g stroke="#adb5bd" stroke-width="2">' +
    [-62, -31, 0, 31, 62].map(function (a) {
      var r = (a - 90) * Math.PI / 180;
      return '<line x1="' + (75 + 18 * Math.cos(r)) + '" y1="' + (64 + 18 * Math.sin(r)) +
             '" x2="' + (75 + 22 * Math.cos(r)) + '" y2="' + (64 + 22 * Math.sin(r)) + '"/>';
    }).join('') + '</g>' +
    '<line x1="75" y1="64" x2="75" y2="46" stroke="#e03131" stroke-width="4" stroke-linecap="round" ' +
      'transform="rotate(' + angle + ' 75 64)" style="transition:transform .6s"/>' +
    '<circle cx="75" cy="64" r="4" fill="#343a40"/>' +
    '<text x="75" y="112" text-anchor="middle" font-size="15" font-weight="900" fill="#7a4d00">' + esc(label) + '</text></svg>';
}

/* ================= 界面 ================= */
var CSS = [
'.tqm-launcher{position:fixed;left:12px;bottom:178px;z-index:10010;border:0;border-radius:999px;padding:14px 20px;',
' background:linear-gradient(#51cf66,#2f9e44);color:#fff;font:900 19px inherit;box-shadow:0 6px 0 #1e6b2e,0 10px 22px rgba(0,0,0,.25);cursor:pointer}',
'.tqm-launcher:active{transform:translateY(3px)}',
'#tqmModal{position:fixed;inset:0;z-index:100200;background:rgba(43,24,80,.55);display:grid;place-items:center;padding:10px}',
'#tqmModal.hidden{display:none}',
'.tqm-card{width:min(1020px,98vw);max-height:95vh;overflow-y:auto;overflow-x:hidden;background:#fffdf7;border:5px solid #ffd43b;text-align:left;',
' border-radius:28px;box-shadow:0 18px 50px rgba(0,0,0,.35);font-family:inherit;color:#47256d}',
'.tqm-head{position:sticky;top:0;z-index:3;background:#fff8db;border-bottom:3px solid #ffe08a;padding:10px 14px;',
' display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
'.tqm-title{font-size:clamp(21px,4vw,30px);font-weight:1000;margin-right:auto}',
'.tqm-pill{background:#fff;border:3px solid #ffd43b;border-radius:999px;padding:6px 14px;font-weight:1000;font-size:17px;white-space:nowrap}',
'.tqm-iconbtn{border:0;border-radius:50%;width:48px;height:48px;flex:none;display:grid;place-items:center;font-size:21px;font-weight:900;color:#47256d;background:#fff;box-shadow:0 4px 0 #e6c65c;cursor:pointer;padding:0}',
'.tqm-steps{display:flex;flex-wrap:wrap;gap:6px;padding:10px 14px 0}',
'.tqm-step{border-radius:999px;padding:6px 14px;font-weight:900;font-size:15px;background:#f1eaff;color:#8066a8}',
'.tqm-step.on{background:#6c3fd4;color:#fff}',
'.tqm-body{padding:12px 14px 16px}',
'.tqm-say{display:flex;gap:12px;align-items:center;background:#fff;border:3px solid #ffe3ec;border-radius:20px;padding:10px 14px;margin-bottom:12px}',
'.tqm-say>div:last-child{flex:1;min-width:0;text-align:left}',
'.tqm-bubble{font-size:clamp(17px,2.6vw,21px);font-weight:900;line-height:1.45}',
'.tqm-who{font-size:14px;font-weight:900;color:#e84393}',
'.tqm-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}',
'.tqm-tab{border:3px solid #e5dbff;background:#fff;border-radius:18px;padding:10px 16px;font:900 18px inherit;color:#47256d;cursor:pointer;min-height:54px}',
'.tqm-tab.on{color:#fff}',
'.tqm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(124px,1fr));gap:10px}',
'.tqm-item{text-align:center;position:relative;border:3px solid #ffe3ec;background:#fff;border-radius:20px;padding:12px 6px 10px;',
' font-family:inherit;color:#47256d;cursor:pointer;box-shadow:0 5px 0 #f3c6da;min-height:128px}',
'.tqm-item:active{transform:translateY(3px);box-shadow:0 2px 0 #f3c6da}',
'.tqm-item .emo{font-size:46px;line-height:1.1;display:block}',
'.tqm-item .nm{font-size:19px;font-weight:1000;display:block}',
'.tqm-item .en{font-size:13px;font-weight:800;color:#977ab8;display:block}',
'.tqm-price{display:inline-block;margin-top:5px;background:#fff3bf;border:2px dashed #e0a800;border-radius:8px;',
' padding:2px 10px;font-weight:1000;font-size:16px;color:#7a4d00;transform:rotate(-2deg)}',
'.tqm-incart{position:absolute;top:6px;right:6px;background:#2f9e44;color:#fff;border-radius:999px;',
' min-width:30px;height:30px;display:grid;place-items:center;font-weight:1000;font-size:16px;padding:0 6px}',
'.tqm-shelf{border-radius:20px;padding:14px 12px 18px;margin-bottom:12px;border:3px solid rgba(0,0,0,.06)}',
'.tqm-shelf h3{margin:0 0 10px;font-size:21px}',
'.tqm-awning{height:26px;border-radius:14px 14px 4px 4px;margin-bottom:0;background:repeating-linear-gradient(90deg,var(--c) 0 34px,#fff 34px 68px)}',
'.tqm-stallhead{border-radius:0 0 20px 20px;padding:8px 14px 12px;margin-bottom:12px}',
'.tqm-foot{position:sticky;bottom:0;z-index:3;background:#fff8db;border-top:3px solid #ffe08a;padding:10px 14px;',
' display:flex;flex-wrap:wrap;align-items:center;gap:10px}',
'.tqm-cartinfo{font-size:19px;font-weight:1000;margin-right:auto}',
'.tqm-btn{border:0;border-radius:999px;padding:14px 24px;font:900 19px inherit;color:#fff;cursor:pointer;min-height:56px;',
' background:linear-gradient(#8b5cf6,#6c3fd4);box-shadow:0 5px 0 #4c1d95}',
'.tqm-btn.green{background:linear-gradient(#51cf66,#2f9e44);box-shadow:0 5px 0 #1e6b2e}',
'.tqm-btn.orange{background:linear-gradient(#ffb020,#f76707);box-shadow:0 5px 0 #b54708}',
'.tqm-btn.blue{background:linear-gradient(#4dabf7,#1971c2);box-shadow:0 5px 0 #0b4f8a}',
'.tqm-btn.gray{background:#e9ecef;color:#495057;box-shadow:0 5px 0 #adb5bd}',
'.tqm-btn:active{transform:translateY(3px)}',
'.tqm-btn:disabled{opacity:.45;cursor:default}',
'.tqm-line{display:flex;flex-wrap:wrap;align-items:center;gap:10px;background:#fff;border:3px solid #f1eaff;',
' border-radius:18px;padding:10px 14px;margin-bottom:9px;font-size:18px;font-weight:900}',
'.tqm-line .emo{font-size:36px}.tqm-line .grow{flex:1;min-width:120px}',
'.tqm-qty{display:flex;align-items:center;gap:8px}',
'.tqm-qty button{width:46px;height:46px;border-radius:50%;border:0;font-size:24px;font-weight:1000;cursor:pointer;background:#ffe3ec;color:#c2255c}',
'.tqm-big{font-size:clamp(20px,3.4vw,27px);font-weight:1000;line-height:1.5}',
'.tqm-warn{background:#fff5f5;border:3px solid #ffa8a8;border-radius:18px;padding:12px 16px;font-size:18px;font-weight:900;margin:10px 0}',
'.tqm-ok{background:#ebfbee;border:3px solid #8ce99a;border-radius:18px;padding:12px 16px;font-size:18px;font-weight:900;margin:10px 0}',
'.tqm-queue{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:center;gap:18px;background:linear-gradient(#e7f5ff,#fff);',
' border:3px solid #a5d8ff;border-radius:22px;padding:16px 10px 8px;margin-bottom:12px;text-align:center}',
'.tqm-person{font-weight:900;font-size:15px}.tqm-person .tag{display:block;margin-top:2px}',
'.tqm-counter{background:#ffa94d;border:3px solid #e8590c;border-radius:14px;padding:14px 18px;font-weight:1000;font-size:19px;align-self:center}',
'.tqm-scanline{display:flex;align-items:center;gap:12px;background:#fff;border:3px dashed #ced4da;border-radius:16px;',
' padding:9px 14px;margin-bottom:8px;font-size:18px;font-weight:900}',
'.tqm-scanline.done{border-style:solid;border-color:#8ce99a;background:#ebfbee}',
'.tqm-paygrid{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}',
'.tqm-pay{border:3px solid #ffd43b;background:linear-gradient(#fff9db,#ffec99);border-radius:18px;padding:14px 20px;',
' font:1000 21px inherit;color:#7a4d00;cursor:pointer;min-height:62px;box-shadow:0 5px 0 #e0a800}',
'.tqm-pay.on{outline:4px solid #2f9e44}',
'.tqm-coin{display:inline-grid;place-items:center;width:52px;height:52px;border-radius:50%;margin:3px;',
' background:radial-gradient(circle at 35% 30%,#fff3bf,#ffd43b 60%,#e0a800);border:3px solid #b8860b;',
' font-weight:1000;font-size:19px;color:#7a4d00;vertical-align:middle}',
'.tqm-receipt{max-width:420px;margin:12px auto;background:#fff;border:2px solid #dee2e6;padding:18px 20px;',
' font-size:17px;font-weight:800;line-height:1.9;text-align:left;box-shadow:0 8px 20px rgba(0,0,0,.12);',
' clip-path:polygon(0 0,100% 0,100% calc(100% - 8px),95% 100%,90% calc(100% - 8px),85% 100%,80% calc(100% - 8px),75% 100%,70% calc(100% - 8px),65% 100%,60% calc(100% - 8px),55% 100%,50% calc(100% - 8px),45% 100%,40% calc(100% - 8px),35% 100%,30% calc(100% - 8px),25% 100%,20% calc(100% - 8px),15% 100%,10% calc(100% - 8px),5% 100%,0 calc(100% - 8px))}',
'.tqm-receipt h4{margin:0 0 6px;text-align:center;font-size:21px}',
'.tqm-barcode{height:34px;margin-top:8px;background:repeating-linear-gradient(90deg,#343a40 0 3px,#fff 3px 6px,#343a40 6px 7px,#fff 7px 12px)}',
'.tqm-choices{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0}',
'.tqm-center{text-align:center}',
'@media(max-width:640px){.tqm-grid{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}',
' .tqm-launcher{bottom:168px;font-size:17px;padding:12px 16px}.tqm-btn{font-size:17px;padding:12px 18px}}'
].join('\n');

var S = {
  place: null, // 'supermarket' | 'market'
  // 超市
  zone: 'food', cart: createCart(), view: 'shelf', queuePos: 2,
  scanned: 0, payChoice: null, receipt: null, msg: '', lastAdded: '',
  // 菜市场
  stall: 'veg', sel: null, jin: 1, asked: 0, discount: 0, gift: '',
  ownerSay: '', mview: 'stall', mpayChoice: null, mreceipt: null, bag: bagLoad()
};
var modal = null, launcher = null, built = false;

function buildUI() {
  if (built) return; built = true;
  var style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  modal = document.createElement('div');
  modal.id = 'tqmModal'; modal.className = 'hidden';
  modal.innerHTML = '<div class="tqm-card" role="dialog" aria-modal="true">' +
    '<div class="tqm-head"><div class="tqm-title" id="tqmTitle"></div>' +
    '<span class="tqm-pill" id="tqmBalance"></span>' +
    '<button class="tqm-iconbtn" data-act="sound" id="tqmSound" aria-label="声音开关">🔊</button>' +
    '<button class="tqm-iconbtn" data-act="close" aria-label="关闭">✕</button></div>' +
    '<div class="tqm-steps" id="tqmSteps"></div>' +
    '<div class="tqm-body" id="tqmBody"></div>' +
    '<div class="tqm-foot" id="tqmFoot"></div></div>';
  document.body.appendChild(modal);
  modal.addEventListener('click', onClick);
  launcher = document.createElement('button');
  launcher.className = 'tqm-launcher'; launcher.style.display = 'none';
  launcher.addEventListener('click', function () {
    open(launcher.dataset.place || 'supermarket');
  });
  document.body.appendChild(launcher);
}
function $(id) { return document.getElementById(id); }
function stepsHTML(list, onIdx) {
  return list.map(function (s, i) {
    return '<span class="tqm-step' + (i === onIdx ? ' on' : '') + '">' + s + '</span>';
  }).join('');
}
function sayHTML(person, who, text) {
  return '<div class="tqm-say"><div class="tqm-person">' + personSVG(person, 64) + '</div>' +
    '<div><div class="tqm-who">' + esc(who) + '</div><div class="tqm-bubble">' + esc(text) + '</div></div></div>';
}
function payHTML(total, choice, act) {
  return '<div class="tqm-big">一共要付 <b style="color:#e8590c">' + total + ' 乐币</b>。你给多少钱？</div>' +
    '<div class="tqm-paygrid">' + payOptions(total).map(function (v) {
      return '<button class="tqm-pay' + (choice === v ? ' on' : '') + '" data-act="' + act + '" data-v="' + v + '">' +
        '🪙 ' + v + ' 乐币' + (v === total ? '<br><small>正好付清</small>' : '') + '</button>';
    }).join('') + '</div>' +
    (choice != null && choice < total
      ? '<div class="tqm-warn">给 ' + choice + ' 乐币还不够，还差 ' + (total - choice) + ' 乐币，再选大一点的吧。</div>'
      : choice != null && choice > total
        ? '<div class="tqm-ok">给 ' + choice + ' 乐币，找零 ' + (choice - total) + ' 乐币：' +
          changeBreakdown(choice - total).map(function (c) { return '<span class="tqm-coin">' + c + '</span>'; }).join('') + '</div>'
        : '');
}
function receiptHTML(r, balanceAfter) {
  return '<div class="tqm-receipt"><h4>🧾 ' + esc(r.shop) + '</h4>' +
    r.rows.map(function (row) { return '<div>' + esc(row) + '</div>'; }).join('') +
    '<div style="border-top:2px dashed #ced4da;margin-top:6px;padding-top:6px">一共 <b>' + r.total +
    ' 乐币</b><br>付了 ' + r.pay + ' 乐币　找零 <b>' + r.change + ' 乐币</b><br>还剩 ' + balanceAfter +
    ' 乐币<br>谢谢惠顾，欢迎再来！</div><div class="tqm-barcode"></div></div>';
}
function insufficientHTML(total) {
  var bal = wallet.get();
  if (bal >= total) return '';
  return '<div class="tqm-warn">🪙 乐币不够啦：要 ' + total + ' 乐币，你有 ' + bal +
    ' 乐币，还差 ' + (total - bal) + '。可以放回一样东西，或先去学习、打工赚乐币再来买。</div>';
}

/* ---------- 超市 ---------- */
function renderSupermarket() {
  $('tqmTitle').textContent = '🛒 ' + SUPERMARKET.name;
  var stepIdx = { shelf: 0, cart: 1, queue: 2, scan: 2, pay: 2, done: 3 }[S.view];
  $('tqmSteps').innerHTML = stepsHTML(['① 推车选东西', '② 看看购物车', '③ 排队结账', '④ 拿小票回家'], stepIdx);
  var body = '', foot = '';
  var total = cartTotal(S.cart), count = cartCount(S.cart);

  if (S.view === 'shelf') {
    body += sayHTML(SUPERMARKET.cashier, SUPERMARKET.cashier.name,
      '欢迎光临！推上购物车，点一点货架上的东西，就能放进车里啦。');
    body += '<div class="tqm-tabs">' + SUPERMARKET.zones.map(function (z) {
      var on = z.id === S.zone;
      return '<button class="tqm-tab' + (on ? ' on' : '') + '" data-act="zone" data-v="' + z.id + '"' +
        (on ? ' style="background:' + z.color + ';border-color:' + z.color + '"' : '') + '>' +
        z.icon + ' ' + z.name + '</button>';
    }).join('') + '</div>';
    var zone = SUPERMARKET.zones.filter(function (z) { return z.id === S.zone; })[0];
    body += '<div class="tqm-shelf" style="background:' + zone.bg + '"><h3 style="color:' + zone.color + '">' +
      zone.icon + ' ' + zone.name + '货架</h3><div class="tqm-grid">' +
      zone.items.map(function (it) {
        var inCart = 0;
        S.cart.lines.forEach(function (l) { if (l.id === it.id) inCart = l.qty; });
        return '<button class="tqm-item" data-act="add" data-v="' + it.id + '">' +
          (inCart ? '<span class="tqm-incart">×' + inCart + '</span>' : '') +
          '<span class="emo">' + it.emoji + '</span><span class="nm">' + it.zh + '</span>' +
          '<span class="en">' + it.en + '</span><span class="tqm-price">' + it.price + ' 乐币</span></button>';
      }).join('') + '</div></div>';
    if (S.lastAdded) body += '<div class="tqm-ok">' + esc(S.lastAdded) + '</div>';
    foot = '<span class="tqm-cartinfo" id="tqmCartInfo">🛒 购物车 ' + count + ' 件 · 共 ' + total + ' 乐币</span>' +
      '<button class="tqm-btn blue" data-act="toCart"' + (count ? '' : ' disabled') + '>看看购物车</button>' +
      '<button class="tqm-btn green" data-act="toQueue"' + (count ? '' : ' disabled') + '>去收银台结账 →</button>';
  }
  else if (S.view === 'cart') {
    body += '<div class="tqm-big">🛒 你的购物车</div>';
    if (!count) body += '<div class="tqm-warn">购物车是空的，去货架上选几样东西吧！</div>';
    body += cartDetailed(S.cart).map(function (l) {
      return '<div class="tqm-line"><span class="emo">' + l.item.emoji + '</span>' +
        '<span class="grow">' + l.item.zh + '<br><small>' + l.item.price + ' 乐币 × ' + l.qty + ' = ' + l.subtotal + ' 乐币</small></span>' +
        '<span class="tqm-qty"><button data-act="dec" data-v="' + l.id + '" aria-label="少一个">−</button>' +
        '<b>' + l.qty + '</b><button data-act="inc" data-v="' + l.id + '" aria-label="多一个">＋</button></span></div>';
    }).join('');
    body += '<div class="tqm-big">一共 ' + count + ' 件，<b style="color:#e8590c">' + total + ' 乐币</b></div>';
    body += insufficientHTML(total);
    foot = '<button class="tqm-btn gray" data-act="toShelf">← 继续选东西</button>' +
      '<span class="tqm-cartinfo"></span>' +
      '<button class="tqm-btn green" data-act="toQueue"' + (count ? '' : ' disabled') + '>去收银台排队 →</button>';
  }
  else if (S.view === 'queue') {
    var ahead = QUEUE_CUSTOMERS.slice(0, S.queuePos);
    body += sayHTML(SUPERMARKET.cashier, SUPERMARKET.cashier.name,
      S.queuePos > 0 ? '请排好队哦，前面还有 ' + S.queuePos + ' 个人，轮到你我会叫你。'
                     : '轮到你啦！把购物车推过来，我帮你扫码。');
    body += '<div class="tqm-queue">' +
      '<div class="tqm-person">' + personSVG(SUPERMARKET.cashier, 84) + '<span class="tag">收银员小梅</span></div>' +
      '<div class="tqm-counter">收银台<br>🖥️ 扫码机</div>' +
      ahead.map(function (c) {
        return '<div class="tqm-person">' + personSVG(c, 76) + '<span class="tag">' + c.name + ' 🛒</span></div>';
      }).join('') +
      '<div class="tqm-person"><div style="font-size:64px;line-height:1.25">🧒</div><span class="tag">你 🛒×' + count + '</span></div></div>';
    if (S.msg) body += '<div class="tqm-ok">' + esc(S.msg) + '</div>';
    foot = '<button class="tqm-btn gray" data-act="toCart">← 回购物车</button><span class="tqm-cartinfo"></span>' +
      (S.queuePos > 0
        ? '<button class="tqm-btn orange" data-act="queueStep">🚶 往前走一步</button>'
        : '<button class="tqm-btn green" data-act="toScan">把东西放上收银台 →</button>');
  }
  else if (S.view === 'scan') {
    var units = [];
    cartDetailed(S.cart).forEach(function (l) {
      for (var i = 0; i < l.qty; i++) units.push(l.item);
    });
    var scannedTotal = units.slice(0, S.scanned).reduce(function (s, it) { return s + it.price; }, 0);
    body += sayHTML(SUPERMARKET.cashier, SUPERMARKET.cashier.name,
      S.scanned < units.length ? '我一件一件扫码，你帮我按扫码机，听“滴”的一声！'
                               : '全部扫完啦，一共 ' + total + ' 乐币。');
    body += units.map(function (it, i) {
      var done = i < S.scanned;
      return '<div class="tqm-scanline' + (done ? ' done' : '') + '"><span style="font-size:34px">' + it.emoji +
        '</span><span style="flex:1">' + it.zh + '</span><span>' + it.price + ' 乐币</span>' +
        '<span>' + (done ? '✅ 滴！已扫码' : '等着扫码…') + '</span></div>';
    }).join('');
    body += '<div class="tqm-big">已扫 ' + S.scanned + ' / ' + units.length + ' 件 · 小计 ' + scannedTotal + ' 乐币</div>';
    foot = '<span class="tqm-cartinfo"></span>' +
      (S.scanned < units.length
        ? '<button class="tqm-btn orange" data-act="scanOne">📷 滴！扫码下一件</button>'
        : '<button class="tqm-btn green" data-act="toPay">去付款 →</button>');
  }
  else if (S.view === 'pay') {
    body += sayHTML(SUPERMARKET.cashier, SUPERMARKET.cashier.name, '一共 ' + total + ' 乐币，你想给我多少钱呢？');
    body += payHTML(total, S.payChoice, 'payChoice');
    body += insufficientHTML(total);
    if (S.msg) body += '<div class="tqm-warn">' + esc(S.msg) + '</div>';
    foot = '<button class="tqm-btn gray" data-act="toCart">← 放回一样东西</button><span class="tqm-cartinfo"></span>' +
      '<button class="tqm-btn green" data-act="payNow"' +
      (S.payChoice == null || S.payChoice < total ? ' disabled' : '') + '>💰 给收银员 ' +
      (S.payChoice == null ? '' : S.payChoice + ' ') + '乐币</button>';
  }
  else if (S.view === 'done') {
    body += sayHTML(SUPERMARKET.cashier, SUPERMARKET.cashier.name,
      '收好小票和找零，东西都装进购物袋啦，欢迎下次再来！');
    if (S.receipt) {
      body += receiptHTML(S.receipt, wallet.get());
      if (S.receipt.change > 0)
        body += '<div class="tqm-center tqm-big">找零给你：' +
          changeBreakdown(S.receipt.change).map(function (c) { return '<span class="tqm-coin">' + c + '</span>'; }).join('') + '</div>';
    }
    body += '<div class="tqm-center" style="font-size:56px">🛍️</div>';
    foot = '<button class="tqm-btn blue" data-act="again">再逛逛超市</button><span class="tqm-cartinfo"></span>' +
      '<button class="tqm-btn green" data-act="close">提着购物袋回家 🏠</button>';
  }
  $('tqmBody').innerHTML = body;
  $('tqmFoot').innerHTML = foot;
}

/* ---------- 菜市场 ---------- */
function curStall() { return MARKET.stalls.filter(function (s) { return s.id === S.stall; })[0]; }
function marketTotal() {
  if (!S.sel) return 0;
  return Math.max(1, weighPrice(S.sel.price, S.jin) - S.discount);
}
function renderMarket() {
  $('tqmTitle').textContent = '🥬 ' + MARKET.name;
  var stepIdx = { stall: 0, weigh: 1, pay: 2, done: 3 }[S.mview];
  $('tqmSteps').innerHTML = stepsHTML(['① 选摊位选菜', '② 称重讲价', '③ 付款', '④ 装袋回家'], stepIdx);
  var stall = curStall(), body = '', foot = '';

  if (S.mview === 'stall' || S.mview === 'weigh') {
    body += '<div class="tqm-tabs">' + MARKET.stalls.map(function (s) {
      var on = s.id === S.stall;
      return '<button class="tqm-tab' + (on ? ' on' : '') + '" data-act="stall" data-v="' + s.id + '"' +
        (on ? ' style="background:' + s.color + ';border-color:' + s.color + '"' : '') + '>' +
        s.icon + ' ' + s.name + '</button>';
    }).join('') + '</div>';
    body += '<div class="tqm-awning" style="--c:' + stall.color + '"></div>' +
      '<div class="tqm-stallhead" style="background:' + stall.bg + '">' +
      sayHTML(stall.owner, stall.name + ' · ' + stall.owner.name,
        S.mview === 'weigh' && S.ownerSay ? S.ownerSay : stall.hello) + '</div>';
    body += '<div class="tqm-grid">' + stall.items.map(function (it) {
      var on = S.sel && S.sel.id === it.id;
      return '<button class="tqm-item" data-act="pick" data-v="' + it.id + '"' +
        (on ? ' style="border-color:' + stall.color + ';outline:3px solid ' + stall.color + '"' : '') + '>' +
        '<span class="emo">' + it.emoji + '</span><span class="nm">' + it.zh + '</span>' +
        '<span class="en">' + it.en + '</span><span class="tqm-price">' + it.price + ' 乐币/斤</span></button>';
    }).join('') + '</div>';

    if (S.mview === 'weigh' && S.sel) {
      var raw = weighPrice(S.sel.price, S.jin);
      body += '<div class="tqm-shelf" id="tqmWeigh" style="background:#fff8db;margin-top:14px">' +
        '<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:center">' +
        '<div class="tqm-center"><div style="font-size:64px">' + S.sel.emoji + '</div>' +
        '<div class="tqm-big">' + S.sel.zh + '</div></div>' +
        '<div class="tqm-center">' + scaleSVG(S.jin, '电子秤') + '</div>' +
        '<div><div class="tqm-big">要多少？</div><div class="tqm-choices">' +
        WEIGHTS.map(function (w) {
          return '<button class="tqm-pay' + (S.jin === w.jin ? ' on' : '') +
            '" data-act="weight" data-v="' + w.jin + '">' + w.label + '</button>';
        }).join('') + '</div>' +
        '<div class="tqm-big">' + S.sel.price + ' 乐币/斤 × ' +
        (S.jin === 0.5 ? '半斤' : S.jin + ' 斤') + ' = <b style="color:#e8590c">' + raw + ' 乐币</b>' +
        (S.discount ? '<br>讲价少了 ' + S.discount + ' 乐币 → <b style="color:#2b8a3e">' + marketTotal() + ' 乐币</b>' : '') +
        (S.gift ? '<br>🎁 ' + stall.owner.name + '还送你' + S.gift : '') + '</div></div></div>' +
        '<div class="tqm-choices" style="justify-content:center">' +
        '<button class="tqm-btn blue" data-act="bargainPolite">🙏 礼貌地问：能便宜一点吗？谢谢！</button>' +
        '<button class="tqm-btn gray" data-act="bargainRude">😤 太贵了！快便宜！</button></div></div>';
      foot = '<button class="tqm-btn gray" data-act="unpick">← 再看看别的</button>' +
        '<span class="tqm-cartinfo">🧺 菜篮里 ' + S.bag.length + ' 样</span>' +
        '<button class="tqm-btn green" data-act="toMPay">就买这个，付 ' + marketTotal() + ' 乐币 →</button>';
    } else {
      foot = '<span class="tqm-cartinfo">🧺 菜篮里 ' + S.bag.length + ' 样' +
        (S.bag.length ? '：' + S.bag.slice(-4).map(function (b) { return b.emoji + b.name; }).join(' ') : '') + '</span>' +
        (S.bag.length ? '<button class="tqm-btn green" data-act="close">买好啦，提菜回家 🏠</button>' : '');
    }
  }
  else if (S.mview === 'pay') {
    var total = marketTotal();
    body += sayHTML(stall.owner, stall.owner.name,
      S.sel.zh + (S.jin === 0.5 ? '半斤' : S.jin + '斤') + '，一共 ' + total + ' 乐币。');
    body += payHTML(total, S.mpayChoice, 'mpayChoice');
    body += insufficientHTML(total);
    if (S.msg) body += '<div class="tqm-warn">' + esc(S.msg) + '</div>';
    foot = '<button class="tqm-btn gray" data-act="backWeigh">← 回去再想想</button><span class="tqm-cartinfo"></span>' +
      '<button class="tqm-btn green" data-act="mpayNow"' +
      (S.mpayChoice == null || S.mpayChoice < total ? ' disabled' : '') + '>💰 给' + stall.owner.name + ' ' +
      (S.mpayChoice == null ? '' : S.mpayChoice + ' ') + '乐币</button>';
  }
  else if (S.mview === 'done') {
    body += sayHTML(stall.owner, stall.owner.name,
      '装好啦！' + (S.gift ? S.gift + '也放进袋子了。' : '') + '拿好找零，路上小心，欢迎再来！');
    body += '<div class="tqm-center"><div style="font-size:72px">🛍️' + (S.sel ? S.sel.emoji : '') + '</div>' +
      '<div class="tqm-big">摊主把菜装进袋子，递给你啦</div></div>';
    if (S.mreceipt) {
      body += receiptHTML(S.mreceipt, wallet.get());
      if (S.mreceipt.change > 0)
        body += '<div class="tqm-center tqm-big">找零给你：' +
          changeBreakdown(S.mreceipt.change).map(function (c) { return '<span class="tqm-coin">' + c + '</span>'; }).join('') + '</div>';
    }
    body += '<div class="tqm-ok">🧺 你的菜篮：' +
      S.bag.map(function (b) { return b.emoji + b.name; }).join('　') + '</div>';
    foot = '<button class="tqm-btn blue" data-act="moreMarket">继续买菜</button><span class="tqm-cartinfo"></span>' +
      '<button class="tqm-btn green" data-act="close">提着菜回家 🏠</button>';
  }
  $('tqmBody').innerHTML = body;
  $('tqmFoot').innerHTML = foot;
}
function render() {
  $('tqmBalance').textContent = '🪙 乐币 ' + wallet.get();
  $('tqmSound').textContent = soundOn ? '🔊' : '🔇';
  if (S.place === 'market') renderMarket(); else renderSupermarket();
  var card = modal.querySelector('.tqm-card');
  if (card) card.scrollTop = 0;
  if (S.place === 'market' && S.mview === 'weigh') {
    var w = $('tqmWeigh');
    if (w && card) setTimeout(function () { try { card.scrollTop += w.getBoundingClientRect().top - card.getBoundingClientRect().top - 118; } catch (e) {} }, 30);
  }
}

/* ================= 交互 ================= */
function flyToCart(fromEl, emoji) {
  try {
    var target = $('tqmCartInfo'); if (!target || !fromEl || !fromEl.getBoundingClientRect) return;
    var a = fromEl.getBoundingClientRect(), b = target.getBoundingClientRect();
    var s = document.createElement('div');
    s.textContent = emoji;
    s.style.cssText = 'position:fixed;z-index:100300;font-size:44px;pointer-events:none;left:' +
      (a.left + a.width / 2 - 22) + 'px;top:' + (a.top + 10) + 'px';
    document.body.appendChild(s);
    var anim = s.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: 'translate(' + (b.left + 30 - a.left - a.width / 2) + 'px,' +
          (b.top - a.top - 6) + 'px) scale(.45)', opacity: .7 }
    ], { duration: 550, easing: 'ease-in-out' });
    anim.onfinish = function () { s.remove(); };
    setTimeout(function () { if (s.parentNode) s.remove(); }, 800);
  } catch (e) {}
}
function onClick(ev) {
  var btn = ev.target.closest ? ev.target.closest('[data-act]') : null;
  if (!btn || btn.disabled) return;
  var act = btn.dataset.act, v = btn.dataset.v;
  S.msg = '';
  if (act === 'close') { close(); return; }
  if (act === 'sound') { soundOn = !soundOn; render(); return; }
  /* 超市 */
  if (act === 'zone') { S.zone = v; beep(660, .07); render(); }
  else if (act === 'add') {
    var it = findItem(v); cartAdd(S.cart, v, 1);
    S.lastAdded = it.emoji + ' ' + it.zh + '放进购物车啦（' + it.price + ' 乐币）。购物车共 ' +
      cartCount(S.cart) + ' 件，' + cartTotal(S.cart) + ' 乐币。';
    beep(880, .08); speak(it.zh + '，' + it.price + '乐币，放进购物车。');
    render(); flyToCart(btn, it.emoji);
  }
  else if (act === 'inc') { cartAdd(S.cart, v, 1); render(); }
  else if (act === 'dec') { cartAdd(S.cart, v, -1); render(); }
  else if (act === 'toShelf') { S.view = 'shelf'; render(); }
  else if (act === 'toCart') { S.view = 'cart'; render(); }
  else if (act === 'toQueue') {
    S.view = 'queue'; S.queuePos = 2; S.scanned = 0; S.payChoice = null;
    speak('去收银台排队啦，前面有两个人。'); render();
  }
  else if (act === 'queueStep') {
    S.queuePos = Math.max(0, S.queuePos - 1); beep(740, .09);
    S.msg = S.queuePos > 0 ? '前面的人买好走啦，你往前走一步。' : '轮到你啦！';
    speak(S.msg); render();
  }
  else if (act === 'toScan') { S.view = 'scan'; S.scanned = 0; render(); }
  else if (act === 'scanOne') {
    S.scanned++; beep(1320, .1);
    var units = [];
    cartDetailed(S.cart).forEach(function (l) { for (var i = 0; i < l.qty; i++) units.push(l.item); });
    var it2 = units[S.scanned - 1];
    if (it2) speak('滴，' + it2.zh + '，' + it2.price + '乐币。');
    render();
  }
  else if (act === 'toPay') { S.view = 'pay'; render(); }
  else if (act === 'payChoice') { S.payChoice = +v; beep(760, .07); render(); }
  else if (act === 'payNow') {
    var total = cartTotal(S.cart);
    var lines = cartDetailed(S.cart).map(function (l) {
      return { name: l.item.emoji + ' ' + l.item.zh, detail: l.item.price + '×' + l.qty, subtotal: l.subtotal };
    });
    var r = checkout(wallet, total, S.payChoice, '童趣大超市购物');
    if (!r.ok) { S.msg = r.say; speak(r.say); render(); return; }
    S.receipt = makeReceipt('童趣大超市', lines, r.total, r.pay, r.change);
    cartDetailed(S.cart).forEach(function (l) {
      S.bag.push({ emoji: l.item.emoji, name: l.item.zh + '×' + l.qty, from: 'supermarket' });
    });
    bagSave(S.bag);
    S.cart = createCart(); S.view = 'done'; beep(1046, .16);
    speak('付好啦，找零' + r.change + '乐币，收好小票。'); render();
  }
  else if (act === 'again') { S.view = 'shelf'; S.receipt = null; S.lastAdded = ''; render(); }
  /* 菜市场 */
  else if (act === 'stall') {
    S.stall = v; S.sel = null; S.mview = 'stall'; S.ownerSay = '';
    speak(curStall().owner.name + '说：' + curStall().hello); render();
  }
  else if (act === 'pick') {
    S.sel = findItem(v); S.jin = 1; S.asked = 0; S.discount = 0; S.gift = '';
    S.mview = 'weigh';
    S.ownerSay = S.sel.zh + ' ' + S.sel.price + ' 乐币一斤，要多少？我给你称。';
    beep(880, .08); speak(S.ownerSay); render();
  }
  else if (act === 'weight') {
    S.jin = +v; S.asked = 0; S.discount = 0; S.gift = '';
    S.ownerSay = '好，' + (S.jin === 0.5 ? '半斤' : S.jin + '斤') + ' ' + S.sel.zh +
      '，称好啦，一共 ' + weighPrice(S.sel.price, S.jin) + ' 乐币。';
    beep(980, .09); speak(S.ownerSay); render();
  }
  else if (act === 'bargainPolite' || act === 'bargainRude') {
    var raw = weighPrice(S.sel.price, S.jin) - S.discount;
    var q = bargainQuote(raw, act === 'bargainPolite', S.asked);
    if (act === 'bargainPolite') {
      S.discount += q.discount; S.asked++;
      if (q.gift) S.gift = q.gift;
    }
    S.ownerSay = q.say; speak(q.say); beep(act === 'bargainPolite' ? 1046 : 330, .12); render();
  }
  else if (act === 'unpick') { S.sel = null; S.mview = 'stall'; S.ownerSay = ''; render(); }
  else if (act === 'toMPay') { S.mview = 'pay'; S.mpayChoice = null; render(); }
  else if (act === 'backWeigh') { S.mview = 'weigh'; render(); }
  else if (act === 'mpayChoice') { S.mpayChoice = +v; beep(760, .07); render(); }
  else if (act === 'mpayNow') {
    var stall = curStall(), mtotal = marketTotal();
    var mr = checkout(wallet, mtotal, S.mpayChoice, '菜市场' + stall.name + '买' + S.sel.zh);
    if (!mr.ok) { S.msg = mr.say; speak(mr.say); render(); return; }
    S.mreceipt = makeReceipt('童趣菜市场 · ' + stall.name,
      [{ name: S.sel.emoji + ' ' + S.sel.zh,
         detail: S.sel.price + '乐币/斤×' + (S.jin === 0.5 ? '半斤' : S.jin + '斤') +
                 (S.discount ? '，讲价少' + S.discount : ''),
         subtotal: mtotal }], mr.total, mr.pay, mr.change);
    S.bag.push({ emoji: S.sel.emoji,
                 name: S.sel.zh + (S.jin === 0.5 ? '半斤' : S.jin + '斤'), from: 'market' });
    bagSave(S.bag);
    S.mview = 'done'; beep(1046, .16);
    speak('付好啦，找零' + mr.change + '乐币。' + stall.owner.name + '把菜装进袋子啦。'); render();
  }
  else if (act === 'moreMarket') {
    S.mview = 'stall'; S.sel = null; S.mreceipt = null; S.discount = 0; S.gift = ''; S.asked = 0; render();
  }
}
function open(place) {
  buildUI();
  S.place = place === 'market' ? 'market' : 'supermarket';
  S.msg = '';
  if (S.place === 'supermarket') { if (S.view === 'done') { S.view = 'shelf'; S.receipt = null; } }
  else if (S.mview === 'done') { S.mview = 'stall'; S.mreceipt = null; }
  modal.classList.remove('hidden');
  if (launcher) launcher.style.display = 'none';
  render();
  speak(S.place === 'market' ? '欢迎来到菜市场！先选一个摊位吧。'
                             : '欢迎来到童趣大超市！推上购物车选东西吧。');
}
function close() {
  if (modal) modal.classList.add('hidden');
  tickEntry();
}
function isOpen() { return !!modal && !modal.classList.contains('hidden'); }

/* ================= 入口 + 3D 按需摆货 =================
 * 进超市(shop)/菜市场(market)室内时：左下角出现大按钮（避开摇杆与右侧面板），
 * 并按需加载已有 GLB 购物车/菜篮摆在门口两侧（每间 ≤2 个，离开即移除）。
 * 组名带 tqGoods376 前缀，避免 3.7.6 旧几何审计误删 GLB 零件。 */
var dressedRoom = '', dressGroup = null, dressSlugs = [];
var DRESS = {
  shop: [ { slug: 'shopping_cart', x: -3.4, z: 3.3, size: 1.15, rot: 0.5 },
          { slug: 'shopping_basket', x: 3.4, z: 3.3, size: 0.8, rot: -0.5 } ],
  market: [ { slug: 'egg_basket', x: -3.4, z: 3.3, size: 0.85, rot: 0.4 },
            { slug: 'basket', x: 3.4, z: 3.3, size: 0.85, rot: -0.4 } ]
};
function undress3D() {
  if (dressGroup && dressGroup.parent) dressGroup.parent.remove(dressGroup);
  dressGroup = null;
  if (window.TONGQU_ITEMS375) dressSlugs.forEach(function (s) {
    try { TONGQU_ITEMS375.release(s); } catch (e) {}
  });
  dressSlugs = []; dressedRoom = '';
}
function dress3D(roomId) {
  if (dressedRoom === roomId) return;
  undress3D();
  dressedRoom = roomId;
  var list = DRESS[roomId];
  if (!list || !window.TONGQU_ITEMS375 || typeof THREE === 'undefined' ||
      typeof room === 'undefined' || !room) return;
  try {
    dressGroup = new THREE.Group();
    dressGroup.name = 'tqGoods376_tqMarket377_' + roomId;
    room.add(dressGroup);
    list.forEach(function (d) {
      dressSlugs.push(d.slug);
      TONGQU_ITEMS375.load(d.slug, { size: d.size }).then(function (g) {
        if (!g || dressedRoom !== roomId || !dressGroup) return;
        g.name = 'tqGoods376_tqMarket377_' + d.slug;
        g.position.set(d.x, 0, d.z); g.rotation.y = d.rot;
        dressGroup.add(g);
      }).catch(function () {});
    });
  } catch (e) {}
}
function tickEntry() {
  buildUI();
  var roomId = '';
  try {
    if (typeof mode !== 'undefined' && mode === 'indoor' &&
        typeof current !== 'undefined' && current) roomId = current.id || '';
  } catch (e) {}
  if (roomId === 'shop' || roomId === 'market') {
    dress3D(roomId);
    if (!isOpen()) {
      launcher.dataset.place = roomId === 'shop' ? 'supermarket' : 'market';
      launcher.textContent = roomId === 'shop' ? '🛒 推购物车买东西' : '🥬 去摊位买菜';
      launcher.style.display = 'block';
    }
  } else {
    if (dressedRoom) undress3D();
    if (launcher) launcher.style.display = 'none';
  }
}
buildUI();
setInterval(tickEntry, 800);
setTimeout(tickEntry, 600);

window.TONGQU_MARKET377 = {
  version: '3.7.7-market',
  open: open, close: close, isOpen: isOpen,
  core: CORE, walletMode: function () { wallet.get(); return wallet.mode; },
  balance: function () { return wallet.get(); },
  bag: function () { return S.bag.slice(); },
  state: function () {
    return { place: S.place, view: S.view, mview: S.mview, zone: S.zone, stall: S.stall,
             cartCount: cartCount(S.cart), cartTotal: cartTotal(S.cart),
             queuePos: S.queuePos, scanned: S.scanned, balance: wallet.get(),
             walletMode: wallet.mode, bagCount: S.bag.length, dressedRoom: dressedRoom,
             sel: S.sel ? S.sel.id : null, jin: S.jin, discount: S.discount };
  },
  /* 探针/预览演示钩子（不扣款）：加购、跳视图、演示钱包加币 */
  _demoAdd: function (id, qty) { cartAdd(S.cart, id, qty || 1); if (isOpen()) render(); },
  _demoView: function (view) { S.view = view; if (isOpen()) render(); },
  _demoMarket: function (stall, itemId, jin) {
    S.stall = stall; S.sel = findItem(itemId); S.jin = jin || 1;
    S.asked = 0; S.discount = 0; S.gift = ''; S.mview = 'weigh';
    S.ownerSay = S.sel.zh + ' ' + S.sel.price + ' 乐币一斤，称好啦。';
    if (isOpen()) render();
  },
  _demoCoins: function (n) { var ok = wallet.demoAdd(n); if (isOpen()) render(); return ok; }
};
})();

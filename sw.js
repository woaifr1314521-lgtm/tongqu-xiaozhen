/* 童趣小镇 Service Worker（dev 分支新增）
   - 页面/脚本：先用缓存秒开，后台下载新版，下次打开生效（不会卡在旧版）。
   - GLB 模型/音乐：下载过一次就走缓存，不重复下载。
   - 只处理同站 GET；多人联网等接口请求一律直连，不缓存。
   升级资源时改下面版本号即可清掉旧缓存。 */
'use strict';
var VERSION = 'tongqu-379-v1';
var PAGE_CACHE = VERSION + '-pages';
var ASSET_CACHE = VERSION + '-assets';
var MAX_ASSET_ENTRIES = 400;

self.addEventListener('install', function (event) {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf(VERSION) !== 0) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

function trimCache(cacheName, maxEntries) {
  return caches.open(cacheName).then(function (cache) {
    return cache.keys().then(function (keys) {
      if (keys.length <= maxEntries) return;
      return Promise.all(keys.slice(0, keys.length - maxEntries).map(function (k) {
        return cache.delete(k);
      }));
    });
  }).catch(function () {});
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; /* 外站/联网接口直连 */
  if (url.pathname.indexOf('/api/') >= 0) return;

  var isAsset = /\.(glb|mp3|png|jpg|jpeg|webp|wasm)$/i.test(url.pathname);
  if (isAsset) {
    /* 模型/音乐：缓存优先 */
    event.respondWith(
      caches.open(ASSET_CACHE).then(function (cache) {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.ok) {
              cache.put(req, res.clone());
              trimCache(ASSET_CACHE, MAX_ASSET_ENTRIES);
            }
            return res;
          });
        });
      })
    );
    return;
  }

  var isPageOrScript = req.mode === 'navigate' || /\.(html|js|css|json)$/i.test(url.pathname) || url.pathname.endsWith('/');
  if (isPageOrScript) {
    /* 页面/脚本：6 小时内直接用缓存（不重复下载几 MB 页面）；
       超过 6 小时先用缓存秒开、后台下载新版，下次打开生效。 */
    event.respondWith(
      caches.open(PAGE_CACHE).then(function (cache) {
        return cache.match(req, { ignoreSearch: true }).then(function (hit) {
          var cachedAt = hit ? Number(hit.headers.get('x-tq-cached-at') || 0) : 0;
          var fresh = hit && cachedAt && (Date.now() - cachedAt < 6 * 60 * 60 * 1000);
          if (fresh) return hit;
          var network = fetch(req).then(function (res) {
            if (res && res.ok) {
              var headers = new Headers(res.headers);
              headers.set('x-tq-cached-at', String(Date.now()));
              cache.put(req, new Response(res.clone().body, {
                status: res.status, statusText: res.statusText, headers: headers
              }));
            }
            return res;
          }).catch(function () { return hit; });
          return hit || network;
        });
      })
    );
  }
});

/* 小黑书 Service Worker: 缓存应用外壳, 离线也能刷已收录卡片。
   GitHub API 请求走网络优先, 失败时回退缓存; 不缓存、不执行任何外部仓库代码。 */
const CACHE = "blackbook-shell-v3";
const SHELL = ["./", "./index.html", "./styles.css", "./app.js", "./data/seed.js",
  "./manifest.webmanifest", "./icons/icon.svg", "./icons/icon-192.png",
  "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (url.hostname === "api.github.com") {           // API: 网络优先
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
    return;
  }
  if (url.origin === location.origin) {              // 外壳: 缓存优先, 后台更新
    e.respondWith(caches.match(e.request).then(hit => {
      const net = fetch(e.request).then(resp => {
        if (resp.ok) caches.open(CACHE).then(c => c.put(e.request, resp.clone()));
        return resp;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});

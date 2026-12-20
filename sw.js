'use strict';
const CACHE = 'nvn-v2';
const ASSETS = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-mic-192.png'];

/* ---- IndexedDB: danh sách nhắc hẹn dùng chung với trang ---- */
function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('nvn', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function dbGet(k) {
  const db = await openDb();
  return new Promise((res, rej) => {
    const q = db.transaction('kv').objectStore('kv').get(k);
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}
async function dbSet(k, v) {
  const db = await openDb();
  return new Promise((res, rej) => {
    const tx = db.transaction('kv', 'readwrite');
    tx.objectStore('kv').put(v, k);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

/* ---- Cài đặt, cache ---- */
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
// Mở từ cache trước, đồng thời tải bản mới ở nền để lần sau cập nhật
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const net = fetch(e.request)
        .then((resp) => {
          if (resp && resp.ok && new URL(e.request.url).origin === location.origin) {
            const copy = resp.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return resp;
        })
        .catch(() => hit || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined));
      return hit || net;
    })
  );
});

/* ---- Nhắc hẹn ở nền (chỉ chạy khi trình duyệt cho phép) ---- */
async function checkDue() {
  const list = (await dbGet('reminders')) || [];
  const now = Date.now();
  let changed = false;
  for (const r of list) {
    if (!r.fired && r.ts <= now && now - r.ts < 12 * 3600 * 1000) {
      await self.registration.showNotification('⏰ ' + r.title, {
        body: 'Đã đến giờ: ' + new Date(r.ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        tag: 'nvn-' + r.id,
        icon: 'icon-192.png',
        badge: 'icon-192.png',
        vibrate: [200, 100, 200, 100, 400],
        requireInteraction: true,
        data: { id: r.id },
      });
      r.fired = true;
      changed = true;
    }
  }
  if (changed) await dbSet('reminders', list);
}
self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'nvn-check') e.waitUntil(checkDue());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./index.html');
    })
  );
});

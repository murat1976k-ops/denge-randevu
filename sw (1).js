const CACHE = 'denge-sw-v2';
const SHELL = ['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./scl90.html','./bdi.html','./bai.html'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k.indexOf('denge-sw-') === 0).map(k => caches.delete(k)))).then(() => clients.claim())
));

// Once ag (guncel surum), ag yoksa onbellek: uygulama cevrimdisi da aninda acilir
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SCHEDULE') {
    scheduleReminders(e.data.appointments || []);
  }
});

function scheduleReminders(apts) {
  const now = Date.now();
  apts.forEach(apt => {
    if (apt.status === 'cancelled') return;
    const parts = apt.date.split('-');
    const tParts = apt.time.split(':');
    const aptTime = new Date(
      parseInt(parts[0]), parseInt(parts[1])-1, parseInt(parts[2]),
      parseInt(tParts[0]), parseInt(tParts[1])
    ).getTime();
    const notifTime = aptTime - 24*60*60*1000;
    const delay = notifTime - now;
    if (delay > 0 && delay < 36*60*60*1000) {
      setTimeout(() => {
        self.registration.showNotification('Randevu Hatırlatması — Denge', {
          body: apt.name + ' — Yarın ' + apt.time + ' randevusu var',
          icon: 'https://murat1976k-ops.github.io/denge-randevu/icon.png',
          tag: 'remind-' + apt.id,
          requireInteraction: true,
          vibrate: [200, 100, 200],
          data: apt
        });
      }, delay);
    }
  });
  // Save to cache for periodic sync
  caches.open(CACHE).then(cache => {
    cache.put('appointments', new Response(JSON.stringify(apts)));
  });
}

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({type:'window', includeUncontrolled:true}).then(list => {
      if (list.length) return list[0].focus();
      return clients.openWindow('https://murat1976k-ops.github.io/denge-randevu/');
    })
  );
});

self.addEventListener('periodicsync', e => {
  if (e.tag === 'reminder-check') {
    e.waitUntil(checkFromCache());
  }
});

async function checkFromCache() {
  const cache = await caches.open(CACHE);
  const resp = await cache.match('appointments');
  if (!resp) return;
  const apts = await resp.json();
  scheduleReminders(apts);
}

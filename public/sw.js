// Uygulamanın arka plan kısmı: bildirimleri gösterir, panele ulaşılamayınca açıklama ekranı verir.
// Panelin verisi telefonda saklanmaz; yalnız "ulaşılamıyor" ekranı saklanır.
const DEPO = 'panel-3';
const YEDEK = '/cevrimdisi.html';

self.addEventListener('install', (o) => o.waitUntil(caches.open(DEPO).then((d) => d.add(YEDEK)).then(() => self.skipWaiting())));
self.addEventListener('activate', (o) =>
  o.waitUntil(caches.keys().then((l) => Promise.all(l.filter((a) => a !== DEPO).map((a) => caches.delete(a)))).then(() => self.clients.claim()))
);
self.addEventListener('fetch', (o) => {
  if (o.request.mode !== 'navigate') return;
  o.respondWith(
    fetch(o.request).then(
      async (y) => (y.status >= 502 ? (await caches.match(YEDEK)) || y : y), // ağa ulaşılıyor, panel kapalı
      async () => (await caches.match(YEDEK)) || Response.error()
    )
  );
});

async function bildirimleriGoster() {
  const acikEkran = (await self.clients.matchAll({ type: 'window' })).some((c) => c.visibilityState === 'visible');
  let l = [{ is: '', baslik: 'Panelde yenilik var', metin: 'Ayrıntı alınamadı. Panele bağlantın var mı?' }];
  try {
    const adres = (await self.registration.pushManager.getSubscription())?.endpoint;
    const y = await fetch('/api/bildirimler', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ adres }), signal: AbortSignal.timeout(8000) });
    if (y.status === 401) l = [{ is: '', baslik: 'Girişinin süresi doldu', metin: 'Bildirimlerin sürmesi için panele yeniden gir.' }];
    else if (y.ok) {
      const j = await y.json();
      if (j.bekleyen) await self.navigator.setAppBadge?.(j.bekleyen).catch(() => {});
      if (!j.liste.length && (acikEkran || (await self.registration.getNotifications()).length)) return; // önceki uyandırmada gösterildi
      l = j.liste.length ? j.liste : [{ is: '', baslik: 'Panelde yenilik var', metin: 'Görmek için aç.' }];
    }
  } catch {}
  // Windows'ta ekran açıkken de sağ altta görünür; diğer cihazlarda kullanıcı zaten ekrana bakıyordur.
  if (acikEkran && !/Windows/.test(self.navigator.userAgent)) l = l.filter((b) => !b.is && b.baslik === 'Bildirimler açık');
  await Promise.all(l.map((b) => self.registration.showNotification(b.baslik, { body: b.metin, tag: b.is || 'panel', renotify: true, icon: '/simge-192.png', badge: '/rozet-96.png', lang: 'tr', data: b.is })));
}
self.addEventListener('push', (o) => o.waitUntil(bildirimleriGoster()));

self.addEventListener('notificationclick', (o) => {
  o.notification.close();
  o.waitUntil((async () => {
    const id = o.notification.data;
    const [c] = await self.clients.matchAll({ type: 'window' });
    if (!c) return self.clients.openWindow(id ? '/?is=' + encodeURIComponent(id) : '/');
    if (id) c.postMessage({ isAc: id });
    return c.focus();
  })());
});

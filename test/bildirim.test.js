const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// public/sw.js'i sahte bir tarayıcıda çalıştırır; gösterilen bildirimlerin başlıklarını döner.
async function goster({ cihaz, acikEkran, liste }) {
  const olay = {};
  const cikan = [];
  const self = {
    addEventListener: (ad, is) => { olay[ad] = is; },
    navigator: { userAgent: cihaz },
    clients: { matchAll: async () => (acikEkran ? [{ visibilityState: 'visible' }] : []) },
    registration: {
      pushManager: { getSubscription: async () => ({ endpoint: 'x' }) },
      getNotifications: async () => [],
      showNotification: async (b) => { cikan.push(b); },
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8'), { self, AbortSignal, fetch: async () => ({ ok: true, status: 200, json: async () => ({ bekleyen: 0, liste }) }) });
  let is;
  olay.push({ waitUntil: (p) => { is = p; } });
  await is;
  return cikan;
}
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
const TELEFON = 'Mozilla/5.0 (Linux; Android 16)';
const liste = [{ is: 'a', baslik: 'Pamuk onay bekliyor', metin: 'x' }];

test('Windows’ta ekran açıkken de bildirim çıkar, telefonda çıkmaz', async () => {
  assert.deepEqual(await goster({ cihaz: WINDOWS, acikEkran: true, liste }), ['Pamuk onay bekliyor']);
  assert.deepEqual(await goster({ cihaz: TELEFON, acikEkran: true, liste }), []);
  assert.deepEqual(await goster({ cihaz: TELEFON, acikEkran: false, liste }), ['Pamuk onay bekliyor']);
  assert.deepEqual(await goster({ cihaz: WINDOWS, acikEkran: true, liste: [] }), []); // önceki uyandırmada gösterildi
});

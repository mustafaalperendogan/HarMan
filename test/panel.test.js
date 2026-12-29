const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const KLASOR = fs.mkdtempSync(path.join(os.tmpdir(), 'harman-test-'));
const PORT = 4900 + Math.floor(Math.random() * 90);
const U = `http://localhost:${PORT}`;
const SIFRE = 'uzun-bir-deneme-sifresi';
process.env.PANEL_VERI = path.join(KLASOR, 'veri');
process.env.PANEL_KOK = path.join(KLASOR, 'isler');
const kullanicilar = require('../kullanici.js');
const { metniCoz } = require('../kota.js');

let surec;
let uyandirma = 0; // sahte bildirim servisine gelen istek
const servis = http.createServer((_, y) => { uyandirma++; y.writeHead(201).end(); });
let cerez = '';
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const istek = (yontem, yol, govde, baslik = {}) =>
  fetch(U + yol, { method: yontem, headers: { cookie: cerez, ...(yontem === 'POST' && { Origin: U }), ...baslik }, body: govde && JSON.stringify(govde) });
async function durumBekle(id, durum) {
  for (let n = 0; n < 100; n++) {
    const is = (await (await istek('GET', '/api/isler')).json()).find((i) => i.id === id);
    if (is?.durum === durum) return is;
    await bekle(100);
  }
  assert.fail(`${durum} durumuna gelmedi`);
}

before(async () => {
  await new Promise((r) => servis.listen(0, '127.0.0.1', r));
  const claude = path.join(KLASOR, 'claude');
  fs.copyFileSync(path.join(__dirname, 'sahte-claude.js'), claude);
  fs.chmodSync(claude, 0o755);
  await kullanicilar.kaydet('deneme', SIFRE);
  surec = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...process.env, PANEL_PORT: PORT, PANEL_TUNEL_ADRES: 'panel.ornek.com', PANEL_CLAUDE: claude, PANEL_ERTELE_ARA: 200, PANEL_PUSH_TEST: `http://127.0.0.1:${servis.address().port}` }, stdio: 'inherit' });
  for (let n = 0; n < 50; n++) { try { await fetch(U); break; } catch { await bekle(100); } }
});
after(async () => {
  const kapandi = new Promise((r) => surec.on('exit', r));
  surec.kill();
  servis.close();
  await kapandi;
  fs.rmSync(KLASOR, { recursive: true, force: true });
});

test('girişsiz istek reddedilir, giriş ekranı gelir', async () => {
  assert.equal((await istek('GET', '/api/isler')).status, 401);
  assert.match(await (await istek('GET', '/')).text(), /id="giris"/);
});
test('yanlış şifre ve olmayan kullanıcı aynı cevabı alır', async () => {
  for (const kullanici of ['deneme', 'yok']) {
    const y = await istek('POST', '/api/giris', { kullanici, sifre: 'yanlis-sifre-123' });
    assert.equal(y.status, 401);
    assert.equal((await y.json()).hata, 'Kullanıcı adı veya şifre hatalı.');
  }
});
test('tünel adresi: deneme sınırı ziyaretçi başına', async () => {
  const gir = (ip, sifre, host = 'panel.ornek.com') => new Promise((tamam, red) => {
    const r = http.request({ host: '127.0.0.1', port: PORT, path: '/api/giris', method: 'POST', headers: { Host: host, Origin: `https://${host}`, 'CF-Connecting-IP': ip } }, (y) => { y.resume(); tamam(y); });
    r.on('error', red).end(JSON.stringify({ kullanici: 'deneme', sifre }));
  });
  for (let n = 0; n < 5; n++) assert.equal((await gir('203.0.113.1', 'yanlis')).statusCode, 401);
  assert.equal((await gir('203.0.113.1', SIFRE)).statusCode, 429);
  const y = await gir('203.0.113.2', SIFRE); // başkasının denemeleri kilitlemez
  assert.equal(y.statusCode, 200);
  assert.match(y.headers['set-cookie'][0], /; Secure/);
  assert.equal((await gir('203.0.113.1', SIFRE)).statusCode, 429); // başkasının girişi sınırı sıfırlamaz
  assert.equal((await gir('203.0.113.3', SIFRE, 'baska.ornek.com')).statusCode, 403);
});
test('doğru şifreyle girilir, şifre açık durmaz', async () => {
  const y = await istek('POST', '/api/giris', { kullanici: 'deneme', sifre: SIFRE });
  assert.equal(y.status, 200);
  assert.match(y.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  cerez = y.headers.get('set-cookie').split(';')[0];
  assert.equal((await istek('GET', '/api/isler')).status, 200);
  assert.ok(!fs.readFileSync(path.join(process.env.PANEL_VERI, 'kullanicilar.json'), 'utf8').includes(SIFRE));
});
test('başka siteden gelen istek reddedilir', async () => {
  assert.equal((await istek('POST', '/api/yeni', {}, { Origin: 'http://kotu.ornek' })).status, 403);
});
test('iş çalışır, uygun rençber seçilir', async () => {
  const { id } = await (await istek('POST', '/api/yeni', { ad: 'Araştırma', hesap: 'claude', metin: 'Bak' })).json();
  assert.equal((await durumBekle(id, 'bitti')).isim, 'Kuyucu Halil');
});
test('soru soran iş onay bekler', async () => {
  const { id } = await (await istek('POST', '/api/yeni', { ad: 'Soru', hesap: 'claude', metin: 'SOR' })).json();
  assert.equal((await durumBekle(id, 'onay_bekliyor')).ozet, 'Yazayım mı?');
});
test('sessize alınan iş bildirim göndermez, cevap yazınca yeniden gönderir', async () => {
  const adres = `http://127.0.0.1:${servis.address().port}/cihaz`;
  const bekleyen = async () => (await (await istek('POST', '/api/bildirimler', { adres })).json()).bekleyen;
  const { id } = await (await istek('POST', '/api/yeni', { ad: 'Sessiz', hesap: 'claude', metin: 'SOR' })).json();
  await durumBekle(id, 'onay_bekliyor');
  const once = await bekleyen();
  await istek('POST', '/api/bildirim', { adres });
  assert.equal((await istek('POST', '/api/sessiz', { id, ac: true })).status, 200);
  assert.equal(await bekleyen(), once - 1); // simgedeki sayıdan da düşer

  // Çalışırken sessize alınan iş soru sorunca bildirim gitmez.
  uyandirma = 0;
  const { id: yavas } = await (await istek('POST', '/api/yeni', { ad: 'Yavaş', hesap: 'claude', metin: 'YAVAS SOR' })).json();
  await istek('POST', '/api/sessiz', { id: yavas, ac: true });
  await durumBekle(yavas, 'onay_bekliyor');
  await bekle(400);
  assert.equal(uyandirma, 0);

  // Cevap yazılınca sessizlik biter; yeni soru bildirim gönderir.
  await istek('POST', '/api/mesaj', { idler: [id], metin: 'YAVAS SOR' });
  await durumBekle(id, 'onay_bekliyor');
  await bekle(400);
  assert.equal(uyandirma, 1);
  assert.equal(await bekleyen(), once);
});
test('ertelenen iş sayılmaz, süresi dolunca bildirimle döner', async () => {
  const adres = `http://127.0.0.1:${servis.address().port}/cihaz`;
  const bildirimler = async () => (await istek('POST', '/api/bildirimler', { adres })).json();
  const { id } = await (await istek('POST', '/api/yeni', { ad: 'Ertelenen', hesap: 'claude', metin: 'SOR' })).json();
  await durumBekle(id, 'onay_bekliyor');
  await bekle(400);
  const once = (await bildirimler()).bekleyen;

  for (const zaman of [Date.now() - 1000, Date.now() + 400 * 864e5, 'yarın']) assert.equal((await istek('POST', '/api/ertele', { id, zaman })).status, 400);
  assert.equal((await istek('POST', '/api/ertele', { id, zaman: Date.now() + 1200 })).status, 200);
  assert.equal((await bildirimler()).bekleyen, once - 1);
  uyandirma = 0;
  await bekle(1900);
  const b = await bildirimler();
  assert.equal(b.bekleyen, once);
  assert.equal(uyandirma, 1);
  assert.match(b.liste.at(-1).baslik, /yeniden seni bekliyor/);

  // Cevap yazılınca erteleme biter; çalışan ve biten iş ertelenemez.
  await istek('POST', '/api/ertele', { id, zaman: Date.now() + 3600e3 });
  await istek('POST', '/api/mesaj', { idler: [id], metin: 'Bitir' });
  await durumBekle(id, 'bitti');
  assert.equal((await istek('POST', '/api/ertele', { id, zaman: Date.now() + 3600e3 })).status, 400);
});
test('ayarlar kaydedilir, geçersizi reddedilir', async () => {
  const p = { donusSaati: '08:30', isGunleri: [1, 2, 3], resmiTatil: false, tatiller: ['2027-03-09'] };
  assert.equal((await istek('POST', '/api/parametre', p)).status, 200);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(process.env.PANEL_VERI, 'parametreler.json'), 'utf8')), p);
  for (const kotu of [{ donusSaati: '25:00' }, { isGunleri: [] }, { isGunleri: [9] }, { tatiller: ['2027-02-30'] }]) assert.equal((await istek('POST', '/api/parametre', { ...p, ...kotu })).status, 400);
});
test('çalışma klasörünün dışı seçilemez', async () => {
  assert.equal((await istek('POST', '/api/yeni', { ad: 'x', hesap: 'claude', metin: 'x', klasor: '/etc' })).status, 400);
});
test('şifre değişince eski giriş geçersiz olur', async () => {
  await kullanicilar.kaydet('deneme', SIFRE + '-yeni');
  assert.equal((await istek('GET', '/api/isler')).status, 401);
});
test('kısa şifre ve geçersiz ad kabul edilmez', async () => {
  await assert.rejects(kullanicilar.kaydet('deneme', 'kisa'));
  await assert.rejects(kullanicilar.kaydet('__proto__', SIFRE));
});
test('kullanım çıktısı okunur', () => {
  const l = metniCoz('Current session: 27% used · resets Dec 25, 10pm (Europe/Istanbul)', Date.parse('2026-12-25T15:00:00Z'));
  assert.deepEqual(l, [{ tur: 'bes', yuzde: 27, sifir: Date.parse('2026-12-25T19:00:00Z') }]);
});

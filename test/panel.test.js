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
const CODEX_EV = path.join(KLASOR, 'codex-ev');
fs.mkdirSync(CODEX_EV);
fs.mkdirSync(path.join(process.env.PANEL_KOK, 'proje/alt'), { recursive: true });
fs.writeFileSync(path.join(process.env.PANEL_KOK, 'AGENTS.md'), 'Ana kurallar');
fs.writeFileSync(path.join(process.env.PANEL_KOK, 'proje/CLAUDE.md'), 'Proje kuralları');
fs.writeFileSync(path.join(process.env.PANEL_KOK, 'proje/alt/AGENTS.md'), 'Kendi okur');
fs.writeFileSync(path.join(CODEX_EV, 'models_cache.json'), JSON.stringify({ models: [{ slug: 'gpt-sahte', display_name: 'GPT-Sahte', visibility: 'list' }, { slug: 'gizli', visibility: 'hide' }] }));
fs.mkdirSync(process.env.PANEL_VERI, { recursive: true });
fs.writeFileSync(path.join(process.env.PANEL_VERI, 'ayar.json'), JSON.stringify({ hesaplar: { claude: { ad: 'Claude' }, codex: { ad: 'Codex', arac: 'codex', configDir: CODEX_EV } } }));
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
  const codex = path.join(KLASOR, 'codex');
  fs.copyFileSync(path.join(__dirname, 'sahte-codex.js'), codex);
  fs.chmodSync(codex, 0o755);
  await kullanicilar.kaydet('deneme', SIFRE);
  surec = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env: { ...process.env, PANEL_PORT: PORT, PANEL_CLAUDE: claude, PANEL_CODEX: codex, PANEL_ERTELE_ARA: 200, PANEL_PUSH_TEST: `http://127.0.0.1:${servis.address().port}` }, stdio: 'inherit' });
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
const codexCagrilari = () => fs.readFileSync(path.join(CODEX_EV, 'cagrilar.jsonl'), 'utf8').trim().split('\n').map((s) => JSON.parse(s));
async function gorunum() {
  const y = await istek('GET', '/api/canli');
  const okur = y.body.getReader();
  let m = '';
  while (!m.includes('\n\n')) m += Buffer.from((await okur.read()).value).toString();
  await okur.cancel();
  return JSON.parse(m.slice(6, m.indexOf('\n\n')));
}
test('Codex işi çalışır, aynı konuşmada sürer', async () => {
  const { id } = await (await istek('POST', '/api/yeni', { ad: 'Codex işi', hesap: 'codex', metin: 'Bak', klasor: 'proje/alt', model: 'gpt-sahte', caba: 'high' })).json();
  const is = await durumBekle(id, 'onay_bekliyor'); // geri çevrilen “bitti” bildirimi karta yansımaz
  assert.equal(is.ozet, 'Yazayım mı?');
  const [{ a, istem }] = codexCagrilari();
  assert.equal(istem, 'Bak');
  assert.ok(a.includes('--dangerously-bypass-approvals-and-sandbox'));
  assert.equal(a[a.indexOf('-m') + 1], 'gpt-sahte');
  assert.ok(a.includes('model_reasoning_effort="high"'));
  const sistem = JSON.parse(a.find((x) => x.startsWith('developer_instructions=')).slice(23));
  assert.ok(sistem.includes(path.join(process.env.PANEL_KOK, 'AGENTS.md') + ', ' + path.join(process.env.PANEL_KOK, 'proje/CLAUDE.md')));
  assert.ok(!sistem.includes('alt/AGENTS.md')); // çalıştığı klasördekini Codex kendi okur
  const { mesajlar } = await (await istek('GET', '/api/is?id=' + id)).json();
  assert.deepEqual(mesajlar.map((m) => m.kim), ['sen', 'arac', 'cikti', 'ajan']);

  await istek('POST', '/api/mesaj', { idler: [id], metin: 'Onayla' });
  await durumBekle(id, 'bitti');
  assert.deepEqual(codexCagrilari()[1].a.filter((x) => ['resume', 'codex-oturum'].includes(x)), ['resume', 'codex-oturum']);

  const g = await gorunum();
  assert.equal(g.isler.find((i) => i.id === id).sonModel, 'gpt-sahte');
  const h = g.hesaplar.find((x) => x.id === 'codex');
  assert.deepEqual(h.modeller, { 'gpt-sahte': 'GPT-Sahte' });
  assert.deepEqual(h.kota.sinirlar.map((s) => [s.tur, s.yuzde]), [['bes', 7], ['hafta', 21]]);
  assert.equal((await istek('POST', '/api/telefon', { id, ac: true })).status, 400);

  // Bölünce kopya, konuşmanın kopyasıyla kendi oturumunda başlar.
  const { grup } = await (await istek('POST', '/api/bol', { id, haberlesme: true, parcalar: [{ ad: 'A', gorev: 'a', hesap: 'codex' }, { ad: 'B', gorev: 'b', hesap: 'codex' }] })).json();
  await bekle(1500);
  const catal = codexCagrilari().find((c) => c.a[1] === 'fork').a;
  assert.equal(catal.at(-2), 'codex-oturum');
  assert.ok(catal.some((x) => x.startsWith('mcp_servers.grup.env.PANEL_IS=')));
  assert.equal((await gorunum()).isler.find((i) => i.grup === grup && i.id !== id).oturum, 'codex-kopya');
});
test('Codex hatası karta yazılır, modeller karışmaz', async () => {
  const { id } = await (await istek('POST', '/api/yeni', { ad: 'Bozuk', hesap: 'codex', metin: 'BOZUK' })).json();
  assert.equal((await durumBekle(id, 'takildi')).ozet, 'Model desteklenmiyor');
  assert.equal((await istek('POST', '/api/yeni', { ad: 'x', hesap: 'codex', metin: 'x', model: 'opus' })).status, 400);
  assert.equal((await istek('POST', '/api/yeni', { ad: 'x', hesap: 'claude', metin: 'x', model: 'gpt-sahte' })).status, 400);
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

  // Ertelenmiş iş geri alınmadan yeniden zamanlanır; erteleme son çalışma zamanını değiştirmez.
  const calisma = (await gorunum()).isler.find((i) => i.id === id).sonCalisma;
  assert.ok(calisma > 0 && calisma < Date.now() - 1000);
  for (const saat of [1, 5]) assert.equal((await istek('POST', '/api/ertele', { id, zaman: Date.now() + saat * 3600e3 })).status, 200);
  const is = (await gorunum()).isler.find((i) => i.id === id);
  assert.ok(is.ertele > Date.now() + 4 * 3600e3);
  assert.equal(is.sonCalisma, calisma);

  // Cevap yazılınca erteleme biter; çalışan ve biten iş ertelenemez.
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

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { adresDuzelt } = require('../api-istek.js');

const KLASOR = fs.mkdtempSync(path.join(os.tmpdir(), 'harman-api-'));
const VERI = path.join(KLASOR, 'veri');
const KOK = path.join(KLASOR, 'isler');
const PORT = 5000 + Math.floor(Math.random() * 90);
const U = `http://localhost:${PORT}`;
const SIFRE = 'uzun-bir-deneme-sifresi';
const ANAHTAR = 'sk-deneme-cok-gizli-0987654321';
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

// Model yerine geçen sunucu: son mesaja bakarak sıradaki adımı söyler.
const gelen = [];
let sinirda = true;
const arac = (name, args, ek) => ({ role: 'assistant', content: null, tool_calls: [{ id: 'c' + gelen.length, type: 'function', function: { name, arguments: typeof args === 'string' ? args : JSON.stringify(args) } }], ...ek });
const bildir = (durum) => arac('mcp__panel__durum_bildir', { adimlar: [{ ad: 'Bak', bitti: durum === 'bitti' }], durum, ozet: durum === 'bitti' ? 'Tamam' : 'Yazayım mı?' });
function cevap(b) {
  const son = b.messages.at(-1);
  const m = String(son.content);
  if (b.tools?.[0].function.name === 'hazir') return b.model === 'aracsiz' ? { role: 'assistant', content: 'Olur' } : arac('hazir', { sonuc: 'tamam' });
  if (!b.tools) return { role: 'assistant', content: 'ÖZET-1' };
  if (m.includes('ÖZET-1')) return { role: 'assistant', content: 'Yapıldı.' };
  if (son.role === 'user') return m.includes('UYU') ? arac('Bash', { command: 'sleep 61', description: 'Bekler' }) : m.includes('BOZUK') ? arac('Bash', '{yarım') : m.includes('Onayla') ? bildir('bitti') : arac('Bash', { command: 'echo selam > a.txt; cat a.txt', description: 'Dosyayı yazar' }, { reasoning_details: [{ type: 'reasoning.encrypted', data: 'imza' }] });
  if (m.startsWith('selam')) return bildir('onay_bekliyor');
  if (m.includes('geçerli JSON değil')) return bildir('bitti');
  return { role: 'assistant', content: 'Yapıldı.' };
}
const servis = http.createServer(async (q, y) => {
  let g = '';
  for await (const p of q) g += p;
  const ver = (kod, j, baslik) => y.writeHead(kod, { 'Content-Type': 'application/json', ...baslik }).end(JSON.stringify(j));
  if (q.headers.authorization !== 'Bearer ' + ANAHTAR) return ver(401, { error: { message: `Invalid key: ${q.headers.authorization?.slice(7)}` } });
  if (q.url === '/v1/models') return ver(200, { data: [{ id: 'm/bir', name: 'Bir', context_length: 200000, supported_parameters: ['tools'], pricing: { prompt: '0.0000003', completion: '0.0000012' } }, { id: 'm/resim', supported_parameters: ['seed'] }] });
  const b = JSON.parse(g);
  gelen.push(b);
  if (sinirda && b.messages.at(-1).role === 'tool') { sinirda = false; return ver(429, { error: { message: 'slow down' } }, { 'Retry-After': '1' }); }
  ver(200, { choices: [{ message: cevap(b), finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 10, cost: 0.001 } });
});

let surec;
let cerez = '';
let cikti = '';
let hesap;
let ADRES;
const istek = (yol, govde) => fetch(U + yol, { method: govde ? 'POST' : 'GET', headers: { cookie: cerez, ...(govde && { Origin: U }) }, body: govde && JSON.stringify(govde) });
const json = async (yol, govde) => { const y = await istek(yol, govde); const j = await y.json(); assert.equal(y.status, 200, j.hata); return j; };
async function gorunum() {
  const okur = (await istek('/api/canli')).body.getReader();
  let m = '';
  while (!m.includes('\n\n')) m += Buffer.from((await okur.read()).value).toString();
  await okur.cancel();
  return JSON.parse(m.slice(6, m.indexOf('\n\n')));
}
async function durumBekle(id, durum) {
  let is;
  for (let n = 0; n < 100; n++) {
    is = (await gorunum()).isler.find((i) => i.id === id);
    if (is?.durum === durum) return is;
    await bekle(100);
  }
  assert.fail(`${durum} olmadı: ${is?.durum} ${is?.ozet}`);
}
const yeni = (metin, ek) => json('/api/yeni', { ad: 'API işi', hesap, metin, ...ek });

before(async () => {
  await new Promise((r) => servis.listen(0, '127.0.0.1', r));
  ADRES = `http://127.0.0.1:${servis.address().port}/v1`;
  fs.mkdirSync(path.join(KOK, 'proje'), { recursive: true });
  fs.writeFileSync(path.join(KOK, 'AGENTS.md'), 'KURAL-ANA');
  fs.writeFileSync(path.join(KOK, 'proje/AGENTS.md'), 'KURAL-PROJE');
  const claude = path.join(KLASOR, 'claude');
  fs.copyFileSync(path.join(__dirname, 'sahte-claude.js'), claude);
  fs.chmodSync(claude, 0o755);
  const env = { ...process.env, PANEL_VERI: VERI, PANEL_KOK: KOK, PANEL_PORT: PORT, PANEL_CLAUDE: claude };
  await new Promise((r) => spawn(process.execPath, ['-e', `require('./kullanici.js').kaydet('deneme', '${SIFRE}')`], { env, cwd: path.join(__dirname, '..') }).on('exit', r));
  surec = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env });
  for (const s of [surec.stdout, surec.stderr]) s.on('data', (d) => (cikti += d));
  for (let n = 0; n < 50; n++) { try { await fetch(U); break; } catch { await bekle(100); } }
  cerez = (await istek('/api/giris', { kullanici: 'deneme', sifre: SIFRE })).headers.get('set-cookie').split(';')[0];
});
after(async () => {
  const kapandi = new Promise((r) => surec.on('exit', r));
  surec.kill();
  servis.close();
  await kapandi;
  fs.rmSync(KLASOR, { recursive: true, force: true });
});

test('adres: şifresiz yalnız yerel ağda', () => {
  assert.equal(adresDuzelt(' https://openrouter.ai/api/v1/ '), 'https://openrouter.ai/api/v1');
  assert.equal(adresDuzelt('https://a.b/v1/chat/completions'), 'https://a.b/v1');
  assert.equal(adresDuzelt('http://192.168.1.5:11434/v1'), 'http://192.168.1.5:11434/v1');
  for (const k of ['http://a.b/v1', 'http://10.ornek.com/v1', 'ftp://a.b', 'https://ad:sifre@a.b', 'x', '']) assert.equal(adresDuzelt(k), null);
});
test('bağlantı eklenir, anahtar ekrana dönmez', async () => {
  assert.equal((await fetch(U + '/api/baglanti', { method: 'POST', headers: { Origin: U }, body: '{}' })).status, 401);
  const { modeller } = await json('/api/baglanti/modeller', { adres: ADRES, anahtar: ANAHTAR });
  assert.deepEqual(modeller, [{ id: 'm/bir', ad: 'Bir', baglam: 200000, girdi: 0.3, cikti: 1.2 }]); // araç kullanamayan model gelmez
  const yanlis = await istek('/api/baglanti/modeller', { adres: ADRES, anahtar: 'yanlis-anahtar' });
  assert.equal(yanlis.status, 400);
  assert.ok(!(await yanlis.text()).includes('yanlis-anahtar'));
  assert.equal((await istek('/api/baglanti/dene', { adres: ADRES, anahtar: ANAHTAR, model: 'aracsiz' })).status, 400);
  await json('/api/baglanti/dene', { adres: ADRES, anahtar: ANAHTAR, model: 'm/bir' });
  assert.equal((await istek('/api/baglanti', { ad: 'Deneme', adres: ADRES, anahtar: ANAHTAR, modeller: [] })).status, 400);
  hesap = (await json('/api/baglanti', { ad: 'Deneme', adres: ADRES, anahtar: ANAHTAR, modeller })).id;
  assert.equal(fs.statSync(path.join(VERI, 'api-baglantilar.json')).mode & 0o777, 0o600);
  const g = await gorunum();
  assert.equal(g.hesaplar.find((h) => h.id === hesap).api.anahtar, '••••4321');
  assert.ok(!JSON.stringify(g).includes(ANAHTAR));
  // Kayıtlı anahtar başka adrese gönderilmez.
  assert.equal((await istek('/api/baglanti/modeller', { id: hesap, adres: 'http://127.0.0.1:1/v1' })).status, 400);
  await json('/api/baglanti/modeller', { id: hesap, adres: ADRES });
});
test('iş araç kullanır, sorar, aynı konuşmada sürer', async () => {
  const { id } = await yeni('Bak', { klasor: 'proje', caba: 'max' });
  const is = await durumBekle(id, 'onay_bekliyor');
  assert.equal(is.ozet, 'Yazayım mı?');
  assert.equal(is.sonModel, 'm/bir');
  assert.equal(fs.readFileSync(path.join(KOK, 'proje/a.txt'), 'utf8'), 'selam\n');
  assert.ok(Math.abs(is.maliyet - 0.003) < 1e-9);
  const son = gelen.at(-1);
  assert.equal(son.reasoning_effort, 'high');
  assert.match(son.messages[0].content, /KURAL-ANA[\s\S]*KURAL-PROJE/);
  assert.deepEqual(son.messages.find((m) => m.tool_calls).reasoning_details, [{ type: 'reasoning.encrypted', data: 'imza' }]);
  const { mesajlar } = await json('/api/is?id=' + id);
  assert.deepEqual(mesajlar.map((m) => m.kim), ['sen', 'arac', 'cikti', 'ajan']);
  await json('/api/mesaj', { idler: [id], metin: 'Onayla' });
  await durumBekle(id, 'bitti');
  assert.ok(gelen.at(-1).messages.some((m) => m.content === 'Bak'));
  // Bölünen iş konuşmanın kopyasıyla başlar.
  const { grup } = await json('/api/bol', { id, parcalar: [{ ad: 'A', gorev: 'Onayla', hesap }, { ad: 'B', gorev: 'Onayla', hesap }] });
  const kopya = (await gorunum()).isler.find((i) => i.grup === grup && i.id !== id);
  await durumBekle(kopya.id, 'bitti');
  assert.ok(gelen.some((b) => b.messages.some((m) => m.content === 'Bak') && b.messages.some((m) => /kopyasıyla/.test(m.content))));
  assert.ok(gelen.at(-1).tools.some((t) => t.function.name === 'mcp__grup__yaz'));
});
test('bozuk araç girdisi modele geri söylenir', async () => {
  const { id } = await yeni('BOZUK');
  await durumBekle(id, 'bitti');
});
test('durdurulan iş kaldığı yerden sürer', async () => {
  const { id } = await yeni('UYU');
  for (let n = 0; n < 50 && !(await json('/api/is?id=' + id)).mesajlar.some((m) => m.kim === 'arac'); n++) await bekle(100);
  await json('/api/durdur', { id });
  await durumBekle(id, 'takildi');
  await json('/api/mesaj', { idler: [id], metin: 'Onayla' });
  await durumBekle(id, 'bitti');
  const l = gelen.at(-1).messages;
  const n = l.findIndex((m) => m.tool_calls);
  assert.equal(l[n + 1].tool_call_id, l[n].tool_calls[0].id); // yarım kalan çağrı cevapsız bırakılmaz
  assert.match(l[n + 1].content, /Yarıda kesildi/);
});
test('uzayan konuşma özetlenir', async () => {
  await json('/api/baglanti', { id: hesap, ad: 'Deneme', adres: ADRES, modeller: [{ id: 'm/kisa', ad: 'Kısa', baglam: 140 }] });
  const { id } = await yeni('Bak');
  await durumBekle(id, 'sira_sende');
  assert.ok(gelen.some((b) => b.messages.length === 2 && /ÖZET-1/.test(b.messages[1].content))); // eski mesajlar artık gitmez
});
test('silinen bağlantının kartı kalır, anahtar her yerden kalkar', async () => {
  await json('/api/baglanti/sil', { id: hesap });
  const g = await gorunum();
  assert.ok(!g.hesaplar.some((h) => h.id === hesap));
  const is = g.isler.find((i) => i.hesap === hesap);
  assert.equal(is.hesapAd, 'Deneme');
  await json('/api/mesaj', { idler: [is.id], metin: 'Devam' });
  assert.match((await durumBekle(is.id, 'takildi')).ozet, /kaldırılmış/);
  const hepsi = fs.readdirSync(VERI, { recursive: true }).map((d) => path.join(VERI, d)).filter((d) => fs.statSync(d).isFile());
  for (const d of hepsi) assert.ok(!fs.readFileSync(d, 'utf8').includes(ANAHTAR), d);
  assert.ok(!cikti.includes(ANAHTAR));
});

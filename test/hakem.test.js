const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { kararAl } = require('../hakem.js');

const KLASOR = fs.mkdtempSync(path.join(os.tmpdir(), 'harman-hakem-'));
const VERI = path.join(KLASOR, 'veri');
const CODEX_EV = path.join(KLASOR, 'codex-ev');
const PORT = 5100 + Math.floor(Math.random() * 90);
const U = `http://localhost:${PORT}`;
const SIFRE = 'uzun-bir-deneme-sifresi';
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
let surec;
let cerez = '';
const istek = (yol, govde) => fetch(U + yol, { method: govde ? 'POST' : 'GET', headers: { cookie: cerez, ...(govde && { Origin: U }) }, body: govde && JSON.stringify(govde) });
const json = async (yol, govde) => { const y = await istek(yol, govde); const j = await y.json(); assert.equal(y.status, 200, j.hata); return j; };
async function isler() {
  const okur = (await istek('/api/canli')).body.getReader();
  let m = '';
  while (!m.includes('\n\n')) m += Buffer.from((await okur.read()).value).toString();
  await okur.cancel();
  const v = JSON.parse(m.slice(6, m.indexOf('\n\n')));
  return Object.assign(v.isler, { gruplar: v.gruplar });
}
async function kosul(ad, uygun) {
  let l;
  for (let n = 0; n < 120; n++) { l = await isler(); const s = await uygun(l); if (s) return s; await bekle(100); }
  assert.fail(`${ad}: ${JSON.stringify(l.map((i) => [i.ad, i.durum, i.ozet, i.hakem]))}`);
}
const isBul = (id) => (l) => l.find((i) => i.id === id);
const hakemOlunca = (id, durum) => kosul('hakem ' + durum, (l) => { const i = isBul(id)(l); return i.hakem?.durum === durum && i; });
const mesajlar = async (id) => (await json('/api/is?id=' + id)).mesajlar;
const yeni = async (ek) => (await json('/api/yeni', { ad: 'Hesap', hesap: 'claude', metin: 'İki ile ikiyi topla', ...ek })).id;
const bitince = (id) => kosul('bitti', (l) => isBul(id)(l).durum === 'bitti');

// API hakemi: her zaman hatasız bulur.
const gelen = [];
const servis = http.createServer(async (q, y) => {
  let g = '';
  for await (const p of q) g += p;
  const b = JSON.parse(g);
  gelen.push(b);
  const son = b.messages.at(-1);
  y.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ model: 'baska/model-' + gelen.length, choices: [{ message: son.role === 'tool' ? { role: 'assistant', content: 'Baktım, doğru.' } : { role: 'assistant', content: null, reasoning_details: [{ type: 'x' }], tool_calls: [{ id: 'k', type: 'function', function: { name: 'mcp__panel__hakem_karari', arguments: '{"puan":8,"bulgular":[{"onem":"kucuk","sorun":"Yazım","kanit":"satır 1","oneri":"düzelt"}],"dogrulanamayan":["Jira kaydına erişim yok"],"ozet":"İyi"}' } }] } }], usage: { prompt_tokens: 10, completion_tokens: 5 } }));
});

before(async () => {
  await new Promise((r) => servis.listen(0, '127.0.0.1', r));
  for (const d of [VERI, CODEX_EV, path.join(KLASOR, 'isler')]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(VERI, 'ayar.json'), JSON.stringify({ hesaplar: { claude: { ad: 'Claude' }, codex: { ad: 'Codex', arac: 'codex', configDir: CODEX_EV } } }));
  const ikili = {};
  for (const ad of ['claude', 'codex']) { ikili[ad] = path.join(KLASOR, ad); fs.copyFileSync(path.join(__dirname, `sahte-${ad}.js`), ikili[ad]); fs.chmodSync(ikili[ad], 0o755); }
  const env = { ...process.env, PANEL_VERI: VERI, PANEL_KOK: path.join(KLASOR, 'isler'), PANEL_PORT: PORT, PANEL_CLAUDE: ikili.claude, PANEL_CODEX: ikili.codex };
  await new Promise((r) => spawn(process.execPath, ['-e', `require('./kullanici.js').kaydet('deneme', '${SIFRE}')`], { env, cwd: path.join(__dirname, '..') }).on('exit', r));
  surec = spawn(process.execPath, [path.join(__dirname, '../server.js')], { env, stdio: 'inherit' });
  for (let n = 0; n < 50; n++) { try { await fetch(U); break; } catch { await bekle(100); } }
  cerez = (await istek('/api/giris', { kullanici: 'deneme', sifre: SIFRE })).headers.get('set-cookie').split(';')[0];
  await bekle(600); // hesapların girişi yoklansın
});
after(async () => {
  const kapandi = new Promise((r) => surec.on('exit', r));
  surec.kill();
  servis.close();
  await kapandi;
  fs.rmSync(KLASOR, { recursive: true, force: true });
});

test('karar: ciddi hata varken puan 6’yı geçmez, bozuk karar sayılmaz', () => {
  assert.equal(kararAl({ puan: 9, bulgular: [{ onem: 'ciddi', sorun: 'x', kanit: 'y' }] }).puan, 6);
  assert.deepEqual(kararAl({ puan: 11, bulgular: [] }), { puan: 10, bulgular: [], ciddi: 0, dogrulanamayan: [], ozet: '' });
  for (const k of [null, {}, { puan: 'iyi', bulgular: [] }, { puan: 5 }]) assert.equal(kararAl(k), null);
});
test('hakem hata bulur, rençber düzeltir, hakem geçirir', async () => {
  const id = await yeni();
  await bitince(id);
  await json('/api/hakem', { id, hesap: 'codex', not: 'Toplama bak' }); // biten işte hemen başlar
  const is = await hakemOlunca(id, 'gecti');
  assert.equal(is.durum, 'bitti');
  assert.deepEqual([is.hakem.tur, is.hakem.puan, is.hakem.acik], [2, 9.5, 0]);
  const ref = (await isler()).find((i) => i.id === is.hakem.isId);
  assert.equal(ref.hakemlik, id);
  assert.equal(ref.durum, 'bitti');
  assert.ok(ref.sessiz);
  const m = await mesajlar(id);
  const hakemden = m.filter((x) => x.kim === 'arkadas');
  assert.equal(hakemden.length, 2);
  assert.match(hakemden[0].kimden, /^Hakem /);
  assert.match(hakemden[0].metin, /6\/10 · 1 ciddi hata[\s\S]*Toplam yanlış[\s\S]*2\+2=5/);

  const cagri = fs.readFileSync(path.join(CODEX_EV, 'cagrilar.jsonl'), 'utf8').trim().split('\n').map((s) => JSON.parse(s));
  const [ilk, ikinci] = cagri;
  assert.ok(ilk.a.includes('sandbox_mode="read-only"') && !ilk.a.some((x) => x.includes('bypass'))); // dosya değiştiremez
  assert.match(ilk.istem, /Toplama bak[\s\S]*İki ile ikiyi topla[\s\S]*Yapıldı\./);
  assert.ok(ikinci.a.includes('resume')); // aynı hakem sürer
  assert.match(ikinci.istem, /ÖNCEKİ BULGULARIN:\n1\. \[Ciddi\] Toplam yanlış/); // konuşmayı görmeyen model de bilir

  // Araç kullanılmayan kısa cevap yeniden denetlenmez.
  await json('/api/mesaj', { idler: [id], metin: 'Teşekkürler' });
  await bekle(1500);
  const sonra = (await isler()).find((i) => i.id === id);
  assert.deepEqual([sonra.durum, sonra.hakem.durum], ['bitti', 'bekliyor']);
});
test('tur sınırı dolunca kullanıcıya sorulur', async () => {
  const id = await yeni();
  await bitince(id);
  await json('/api/hakem', { id, hesap: 'codex', enCok: 2, not: 'İNATÇI' });
  const is = await hakemOlunca(id, 'sinir');
  assert.equal(is.durum, 'onay_bekliyor');
  assert.equal(is.hakem.tur, 2);
  assert.deepEqual(is.secenekler, ['Bulguları düzelt']);
  await json('/api/bitir', { id });
  assert.equal((await isler()).find((i) => i.id === id).durum, 'bitti');
});
test('kullanıcı araya yazınca denetim kesilir, durdurunca iş kalır', async () => {
  const id = await yeni();
  await bitince(id);
  await json('/api/hakem', { id, hesap: 'codex', not: 'BEKLET' });
  await hakemOlunca(id, 'denetliyor');
  assert.equal((await isler()).find((i) => i.id === id).durum, 'ajan_bekliyor');
  await json('/api/mesaj', { idler: [id], metin: 'Dur, şunu da ekle' });
  await bitince(id);
  assert.equal((await isler()).find((i) => i.id === id).hakem.durum, 'bekliyor');

  await bekle(500);
  await json('/api/hakem/denetle', { id });
  const { hakem } = await hakemOlunca(id, 'denetliyor');
  await kosul('hakem çalışıyor', (l) => isBul(hakem.isId)(l)?.durum === 'calisiyor');
  await json('/api/durdur', { id: hakem.isId });
  const is = await hakemOlunca(id, 'hata');
  assert.match(is.ozet, /durdurdun/);
});
test('karar vermeyen hakem bir kez uyarılır, sonra kullanıcıya düşer', async () => {
  const id = await yeni();
  await bitince(id);
  await json('/api/hakem', { id, hesap: 'codex', not: 'KARARSIZ' });
  // Uyarıdan sonra karar gelir (sahte Codex ikinci istekte geçirir).
  const is = await hakemOlunca(id, 'gecti');
  assert.equal(is.hakem.tur, 1);
});
test('hakem rençberden veri ister, cevap ona döner, tur artmaz', async () => {
  const id = await yeni();
  await bitince(id);
  const once = (await isler()).find((i) => i.id === id).adimlar;
  await json('/api/hakem', { id, hesap: 'codex', not: 'VERİSOR' });
  const is = await hakemOlunca(id, 'gecti');
  assert.equal(is.hakem.tur, 1);
  assert.deepEqual(is.adimlar, once);
  const m = (await mesajlar(id)).filter((x) => x.kim === 'arkadas');
  assert.match(m[0].metin, /bilgi istiyor:\n1\. Kaynak satırı ver/);
  const son = JSON.parse(fs.readFileSync(path.join(CODEX_EV, 'cagrilar.jsonl'), 'utf8').trim().split('\n').at(-1));
  assert.match(son.istem, /sorularına cevap verdi[\s\S]*CEVABI:\nYapıldı\./);
  assert.ok(!son.istem.includes('Kaynak satırı ver'));

  // Yazışma ekranı: soru, cevap ve karar sırayla; kullanıcıyla konuşma yok.
  const { yazisma } = await json('/api/hakem/yazisma?id=' + id);
  const konusma = yazisma.filter((x) => x.taraf !== 'olay');
  assert.deepEqual(konusma.map((x) => x.taraf), ['hakem', 'rencber', 'hakem']);
  assert.ok(!JSON.stringify(yazisma).includes('İki ile ikiyi topla'));
  assert.deepEqual(is.hakem.kayit.map((k) => /^Hakem /.test(k.kimden)), [true, false, true]);
});
async function bolunmus(ek = {}) {
  const id = await yeni();
  await bitince(id);
  const { grup } = await json('/api/bol', { id, parcalar: [{ ad: 'A', gorev: 'a', hesap: 'claude' }, { ad: 'B', gorev: ek.ikinci || 'b', hesap: 'claude' }] });
  return { id, grup };
}
const grupHakemi = (g, durum) => kosul('grup hakemi ' + durum, (l) => { const h = l.gruplar.find((x) => x.id === g)?.hakem; return h?.durum === durum && { h, uye: l.filter((i) => i.grup === g), ref: l.find((i) => i.id === h.isId) }; });
test('grup hakemi hepsi bitince bakar, hatayı sorumlusuna gönderir', async () => {
  const { grup } = await bolunmus();
  await json('/api/hakem', { grup, hesap: 'codex', not: 'VERİSOR' });
  const { h, uye, ref } = await grupHakemi(grup, 'gecti');
  assert.deepEqual([h.tur, h.puan], [1, 9.5]); // veri istemek tur saymaz
  assert.equal(ref.durum, 'bitti');
  assert.equal(ref.grup, undefined);
  assert.ok(uye.every((i) => i.durum === 'bitti'));
  const soru = (await mesajlar(uye[1].id)).filter((m) => /^Grup hakemi /.test(m.kimden));
  assert.match(soru[0].metin, /bilgi istiyor/);
  assert.ok(!(await mesajlar(uye[0].id)).some((m) => /^Grup hakemi /.test(m.kimden))); // ilgisiz parçaya gitmez

  await json('/api/hakem', { grup, hesap: 'codex', not: 'yeni not' }); // aynı hakem, yeni ayar: baştan
  await grupHakemi(grup, 'gecti');
  const { yazisma } = await json('/api/hakem/yazisma?grup=' + grup);
  assert.ok(yazisma.some((m) => m.taraf === 'rencber' && m.kimden === uye[1].isim));
  await json('/api/grup/birlestir', { id: grup });
  assert.ok((await isler()).find((i) => i.id === ref.id).arsiv);
});
test('grup hakemi: düzeltme döngüsü, tur sınırı ve düğme', async () => {
  const { grup } = await bolunmus();
  await json('/api/hakem', { grup, hesap: 'codex', enCok: 2, not: 'İNATÇI' });
  let s = await grupHakemi(grup, 'sinir');
  assert.equal(s.h.tur, 2);
  assert.equal(s.ref.durum, 'onay_bekliyor');
  const giden = (await mesajlar(s.uye[1].id)).filter((m) => /^Grup hakemi /.test(m.kimden));
  assert.equal(giden.length, 1);
  assert.match(giden[0].metin, /Sana düşen[\s\S]*Toplam yanlış/);
  await json('/api/mesaj', { idler: [s.ref.id], metin: 'Bulguları düzelt' });
  await kosul('ikinci gönderim', async () => (await mesajlar(s.uye[1].id)).filter((m) => /^Grup hakemi /.test(m.kimden)).length >= 2);
  s = await grupHakemi(grup, 'sinir');
  assert.ok(!(await mesajlar(s.ref.id)).some((m) => m.kim === 'sen')); // düğme hakemin konuşmasına yazılmaz
  await json('/api/hakem/kaldir', { grup });
  assert.equal((await isler()).gruplar.find((g) => g.id === grup).hakem, undefined);
});
test('grup hakemi bitmemiş parçayı bekler', async () => {
  const { grup } = await bolunmus({ ikinci: 'SOR' });
  await json('/api/hakem', { grup, hesap: 'codex' });
  const bekleyen = await kosul('soru', (l) => l.find((i) => i.grup === grup && i.durum === 'onay_bekliyor'));
  await bekle(600);
  assert.equal((await isler()).gruplar.find((g) => g.id === grup).hakem.durum, 'bekliyor');
  assert.equal((await istek('/api/hakem/denetle', { grup })).status, 409);
  await json('/api/bitir', { id: bekleyen.id });
  await grupHakemi(grup, 'gecti');
});
test('API hakem olabilir; yazma aracı almaz', async () => {
  const { id: api } = await json('/api/baglanti', { ad: 'OpenRouter', adres: `http://127.0.0.1:${servis.address().port}/v1`, modeller: [{ id: 'm/bir', ad: 'Bir' }] });
  const id = await yeni();
  await json('/api/hakem', { id, hesap: api, model: 'm/bir' }); // çalışan işe de atanır
  const is = await hakemOlunca(id, 'gecti');
  assert.equal(is.hakem.puan, 8);
  assert.match((await mesajlar(id)).at(-1).metin, /ciddi hata yok, 1 küçük not · 1 nokta doğrulanamadı \(1\. tur · baska\/model-2\)[\s\S]*Jira kaydına erişim yok/);
  // Model her istekte değişse de konuşma eksiksiz gider, başka modelin düşünme bloğu gitmez.
  assert.ok(gelen[1].messages.some((m) => /İki ile ikiyi topla/.test(m.content)));
  assert.ok(gelen[1].messages.every((m) => !m.reasoning_details));
  const araclar = gelen[0].tools.map((t) => t.function.name);
  assert.deepEqual(araclar, ['Bash', 'Read', 'mcp__panel__hakem_karari', 'mcp__panel__hakem_sor']);

  // Bölünen işte hakem işle kalır, gruba üye olmaz; kaldırılınca arşive gider.
  assert.equal((await istek('/api/bol/oner', { id: is.hakem.isId })).status, 400);
  assert.equal((await istek('/api/hakem', { id: is.hakem.isId, hesap: 'codex' })).status, 400);
  assert.equal((await istek('/api/hakem', { id, hesap: 'codex' })).status, 409); // ikinci hakem atanmaz
  await json('/api/hakem/kaldir', { id });
  const l = await isler();
  assert.equal(l.find((i) => i.id === id).hakem, undefined);
  assert.ok(l.find((i) => i.id === is.hakem.isId).arsiv);
  for (const kotu of [{ hesap: 'ev' }, { hesap: 'yok' }, { hesap: 'codex', enCok: 9 }]) assert.equal((await istek('/api/hakem', { id, ...kotu })).status, 400);
});

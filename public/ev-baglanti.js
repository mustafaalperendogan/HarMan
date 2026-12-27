// HarMan bağlantı programı: başka bir makinedeki Claude Code'u panele bağlar. Bağımlılık yok, Node 22+.
// Panele buradan bağlanır; bu makineye dışarıdan bağlantı gerekmez.
// Panel yalnız "şu turu çalıştır" ve "durdur" diyebilir. Çalışan komut hep aşağıdaki claude komutudur ve
// yalnız ayar.json içindeki klasörlerde başlar.
//
// Kurulum: bu dosya, panel-mcp.js, grup-mcp.js ve ayar.json aynı klasörde durur.
//   ayar.json: { "panel": "https://…", "claude": "…/claude.exe", "kokler": ["…/isler"], "enFazla": 3 }
//   node ev-baglanti.js esles ABCD-EFGH    panelden alınan kodla bir kez eşler (anahtar.txt yazılır)
//   node ev-baglanti.js                    çalıştırır
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFile, execFileSync } = require('child_process');

const SURUM = 4; // 2: dosya eki, 3: grup (başka ajanlarla ortak iş), 4: abonelik kullanım yüzdeleri
const WIN = process.platform === 'win32';
const yol = (ad) => path.join(__dirname, ad);
const ayar = JSON.parse(fs.readFileSync(yol('ayar.json'), 'utf8').replace(/^﻿/, ''));
const PANEL = String(ayar.panel).replace(/\/+$/, '');
const EN_FAZLA = ayar.enFazla || 3;
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

function yaz(m) {
  const satir = `${new Date().toLocaleString('sv-SE')} ${m}`;
  console.log(satir);
  try {
    const d = yol('baglanti.log');
    if (fs.existsSync(d) && fs.statSync(d).size > 5e6) fs.renameSync(d, yol('baglanti.eski.log'));
    fs.appendFileSync(d, satir + '\n');
  } catch {}
}

let anahtar = '';
async function istek(uc, govde, sure = 30000) {
  const y = await fetch(PANEL + uc, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: PANEL, ...(anahtar && { Authorization: 'Bearer ' + anahtar }) },
    body: JSON.stringify(govde),
    redirect: 'error',
    signal: AbortSignal.timeout(sure),
  });
  const j = await y.json().catch(() => ({}));
  if (!y.ok) throw Object.assign(new Error(j.hata || 'HTTP ' + y.status), { kod: y.status });
  return j;
}

// ---------- klasörler ----------
const kokler = (ayar.kokler || []).map((k) => fs.realpathSync.native(k));
const esit = (m) => (WIN ? m.toLowerCase() : m);
function klasorAl(k) {
  const tam = fs.realpathSync.native(String(k)); // bağlantı (junction) izinli klasörün dışına çıkaramaz
  const uygun = kokler.some((kok) => esit(tam) === esit(kok) || esit(tam).startsWith(esit(kok.endsWith(path.sep) ? kok : kok + path.sep)));
  if (!uygun || !fs.statSync(tam).isDirectory()) throw new Error('Klasör izinli değil: ' + k);
  return tam;
}
const klasorler = () =>
  kokler.flatMap((kok) => {
    const ad = path.basename(kok) || kok;
    let alt = [];
    try { alt = fs.readdirSync(kok, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^[._$]/.test(e.name)).map((e) => ({ yol: path.join(kok, e.name), ad: `${ad}/${e.name}` })); } catch {}
    return [{ yol: kok, ad }, ...alt];
  });

// ---------- Claude ----------
function ortam() {
  // Başka bir Claude oturumundan kalan değişkenler ajana geçmez; API anahtarı da kullanılmaz, abonelik girişi geçerlidir.
  return Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() === 'CLAUDE_CODE_GIT_BASH_PATH' || !/^(CLAUDE|ANTHROPIC)/i.test(k)));
}
const girisVar = () =>
  new Promise((coz) =>
    execFile(ayar.claude, ['auth', 'status'], { env: ortam(), timeout: 30000, windowsHide: true }, (_, c) => {
      try { coz(JSON.parse(c).loggedIn === true); } catch { coz(false); }
    }).on('error', () => coz(false))
  );
let giris = false;
// Aboneliğin kullanım yüzdeleri. /usage model çağırmaz, kotadan harcamaz; panele yalnız "Current …" satırları gider.
let kota;
const kotaAl = () =>
  new Promise((coz) =>
    execFile(ayar.claude, ['-p', '/usage', '--output-format', 'json', '--no-session-persistence', '--tools', '', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}'], { env: ortam(), cwd: kokler[0], timeout: 60000, windowsHide: true }, (_, c) => {
      try { coz(String(JSON.parse(c).result).split('\n').filter((s) => /^Current (session|week)/.test(s)).slice(0, 6).join('\n').slice(0, 1000) || undefined); } catch { coz(undefined); }
    }).on('error', () => coz(undefined)).stdin?.end()
  );

// ---------- panele gidecek olaylar ----------
// Her olay numaralıdır; panel aldığını söyleyene kadar burada durur, bağlantı kopsa da kaybolmaz.
const kuyruk = [];
const sayac = new Map(); // tur -> son olay numarası
function olay(tur, o) {
  const n = (sayac.get(tur) || 0) + 1;
  sayac.set(tur, n);
  kuyruk.push({ tur, n, ...o });
  gonder();
}
let gonderiliyor = false;
async function gonder() {
  if (gonderiliyor) return;
  gonderiliyor = true;
  await bekle(100); // art arda gelen satırlar birlikte gitsin
  while (kuyruk.length) {
    let boy = 0;
    let adet = 0;
    while (adet < kuyruk.length && adet < 200 && (boy += JSON.stringify(kuyruk[adet]).length) < 700000) adet++;
    adet = Math.max(1, adet);
    try {
      const y = await istek('/api/uzak/olay', { olaylar: kuyruk.slice(0, adet) });
      kuyruk.splice(0, adet);
      for (const t of y.durdur || []) durdur(t); // panelin artık tanımadığı iş
    } catch (e) {
      if (e.kod === 413 || e.kod === 400) { yaz(`Olay gönderilemedi, atlandı: ${e.message}`); kuyruk.splice(0, 1); continue; }
      await bekle(e.kod === 401 ? 60000 : 3000);
    }
  }
  gonderiliyor = false;
}

const kes = (m, n) => (typeof m === 'string' && m.length > n ? m.slice(0, n) + '…' : m);
// Panelin kullandığı satırlar, gereksiz büyük alanlar kısaltılarak.
function sadelestir(o) {
  const ortak = { type: o.type, parent_tool_use_id: o.parent_tool_use_id || undefined };
  if (o.type === 'system') return o.subtype === 'init' ? { type: 'system', subtype: 'init', model: o.model } : null;
  if (o.type === 'rate_limit_event') return { type: o.type, rate_limit_info: { unifiedWindows: o.rate_limit_info?.unifiedWindows } };
  if (o.type === 'result')
    return { type: 'result', subtype: o.subtype, is_error: o.is_error, result: kes(o.result, 4000), usage: o.usage, duration_api_ms: o.duration_api_ms, num_turns: o.num_turns, modelUsage: o.modelUsage };
  const icerik = o.message?.content;
  if (!Array.isArray(icerik)) return null;
  if (o.type === 'user') {
    const c = icerik.filter((b) => b.type === 'tool_result').map((b) => ({
      type: 'tool_result', tool_use_id: b.tool_use_id, is_error: b.is_error,
      content: typeof b.content === 'string' ? kes(b.content, 5000) : (b.content || []).slice(0, 50).map((x) => (x.type === 'text' ? { type: 'text', text: kes(x.text, 5000) } : { type: x.type })),
    }));
    return c.length ? { ...ortak, message: { content: c } } : null;
  }
  if (o.type === 'assistant') {
    const c = icerik.flatMap((b) => {
      if (b.type === 'text') return [{ type: 'text', text: kes(b.text, 100000) }];
      if (b.type !== 'tool_use') return [];
      const girdi = b.name === 'mcp__panel__durum_bildir' ? b.input : Object.fromEntries(Object.entries(b.input || {}).map(([k, v]) => [k, typeof v === 'string' ? kes(v, 5000) : kes(JSON.stringify(v), 1000)]));
      return [{ type: 'tool_use', id: b.id, name: b.name, input: girdi }];
    });
    return c.length ? { ...ortak, message: { content: c } } : null;
  }
  return null;
}

// ---------- turlar ----------
const turlar = new Map(); // tur -> çalışan süreç
const gorulen = new Set(); // aynı tur iki kez başlamasın
const CALISAN = yol('calisan.json');
const calisanYaz = () => { try { fs.writeFileSync(CALISAN, JSON.stringify([...turlar.values()].map((s) => s.pid))); } catch {} };

// Mesaja eklenen dosyalar buraya iner; 30 günden eskiler silinir.
const EKLER = yol('ekler');
const hazirlanan = new Set(); // dosyaları inen turlar
const vazgecilen = new Set();
async function ekIndir(id) {
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Geçersiz ek');
  const y = await fetch(PANEL + '/api/uzak/ek?id=' + id, { headers: { Authorization: 'Bearer ' + anahtar }, redirect: 'error', signal: AbortSignal.timeout(300000) });
  if (!y.ok) throw new Error('Eklenen dosya alınamadı (HTTP ' + y.status + ')');
  const ad = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(y.headers.get('content-disposition') || '')?.[1] || 'dosya').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+|[.\s]+$/g, '') || 'dosya';
  const klasor = path.join(EKLER, id);
  fs.mkdirSync(klasor, { recursive: true });
  const dosya = path.join(klasor, ad);
  await require('stream/promises').pipeline(require('stream').Readable.fromWeb(y.body), fs.createWriteStream(dosya));
  return dosya;
}
function eskiEkleriSil() {
  try { for (const d of fs.readdirSync(EKLER)) if (/^[0-9a-f-]{36}$/.test(d) && Date.now() - fs.statSync(path.join(EKLER, d)).mtimeMs > 30 * 864e5) fs.rmSync(path.join(EKLER, d), { recursive: true, force: true }); } catch {}
}

async function calistir(k) {
  if (gorulen.has(k.tur)) return;
  gorulen.add(k.tur);
  olay(k.tur, { kabul: true });
  const olmadi = (m) => { yaz(`Tur başlatılmadı: ${m}`); olay(k.tur, { son: -1, hata: m }); };
  if (!/^[0-9a-f-]{36}$/.test(k.oturum)) return olmadi('Geçersiz oturum numarası');
  if (turlar.size + hazirlanan.size >= EN_FAZLA) return olmadi(`Bu makinede aynı anda en fazla ${EN_FAZLA} ajan çalışır`);
  if (k.model && !/^[a-z0-9][a-z0-9.\-[\]]{0,59}$/.test(k.model)) return olmadi('Geçersiz model');
  if (k.caba && !/^[a-z]{1,10}$/.test(k.caba)) return olmadi('Geçersiz çaba');
  if (k.grup && !(/^[0-9a-f-]{36}$/.test(k.grup) && fs.existsSync(yol('grup-mcp.js')))) return olmadi('Grup aracı (grup-mcp.js) bu makinede yok');
  if (k.catal && !/^[0-9a-f-]{36}$/.test(k.catal)) return olmadi('Geçersiz kopya numarası');
  let klasor;
  try { klasor = klasorAl(k.klasor); } catch (e) { return olmadi(e.message); }
  let istem = String(k.istem || '');
  if (k.ekler?.length) {
    hazirlanan.add(k.tur);
    try { for (const id of k.ekler) { const d = await ekIndir(id); istem = istem.replaceAll('{{ek:' + id + '}}', () => d); } }
    catch (e) { return olmadi(e.message); }
    finally { hazirlanan.delete(k.tur); }
    if (vazgecilen.delete(k.tur)) return olmadi('Durduruldu');
  }

  const args = [
    '-p', '--output-format', 'stream-json', '--verbose',
    '--permission-mode', 'bypassPermissions',
    ...(k.model ? ['--model', k.model] : []), ...(k.caba ? ['--effort', k.caba] : []),
    '--append-system-prompt', String(k.sistem || ''),
    '--mcp-config', JSON.stringify({ mcpServers: { panel: { command: process.execPath, args: [yol('panel-mcp.js')], alwaysLoad: true },
      // Gruptaki arkadaşlarına yazma ve dosya gönderme; panele bu makinenin anahtarıyla bağlanır.
      ...(k.grup && { grup: { command: process.execPath, args: [yol('grup-mcp.js')], alwaysLoad: true, env: { PANEL_ADRES: PANEL, PANEL_ANAHTAR: yol('anahtar.txt'), PANEL_IS: k.grup, PANEL_YOL: '/api/uzak/grup' } } }) } }),
    ...(k.devam ? ['--resume', k.oturum] : k.catal ? ['--resume', k.catal, '--fork-session', '--session-id', k.oturum] : ['--session-id', k.oturum]),
  ];
  const surec = spawn(ayar.claude, args, { cwd: klasor, env: ortam(), windowsHide: true });
  turlar.set(k.tur, surec);
  calisanYaz();
  yaz(`Tur başladı: ${k.tur.slice(0, 8)} · ${klasor}`);
  let hata = '';
  let bitti = false;
  surec.stdin.on('error', () => {});
  surec.stdin.end(istem);
  surec.stderr.on('data', (d) => (hata = (hata + d).slice(-2000)));
  require('readline').createInterface({ input: surec.stdout }).on('line', (satir) => {
    let o;
    try { o = sadelestir(JSON.parse(satir)); } catch { return; }
    if (o) olay(k.tur, { satir: o });
  });
  const son = (kod) => {
    if (bitti) return;
    bitti = true;
    turlar.delete(k.tur);
    calisanYaz();
    yaz(`Tur bitti: ${k.tur.slice(0, 8)} · kod ${kod}`);
    olay(k.tur, { son: kod ?? -1, hata: hata.trim() });
  };
  surec.on('error', (e) => { hata = e.message; son(-1); });
  surec.on('close', son);
}
function agaciBitir(pid) {
  if (WIN) execFile('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true }, () => {});
  else try { process.kill(pid, 'SIGTERM'); } catch {}
}
function durdur(tur) {
  if (hazirlanan.has(tur)) return void vazgecilen.add(tur);
  const s = turlar.get(tur);
  if (s) { yaz(`Tur durduruluyor: ${tur.slice(0, 8)}`); agaciBitir(s.pid); }
}
// Program beklenmedik kapanıp yeniden açıldıysa sahipsiz kalan Claude süreçleri kapatılır.
function sahipsizleriKapat() {
  let l = [];
  try { l = JSON.parse(fs.readFileSync(CALISAN, 'utf8')); } catch { return; }
  for (const pid of l) {
    try {
      const ad = WIN ? execFileSync('tasklist', ['/FI', `PID eq ${+pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true }) : fs.readFileSync(`/proc/${+pid}/cmdline`, 'utf8');
      if (ad.toLowerCase().includes('claude')) { yaz(`Sahipsiz süreç kapatılıyor: ${pid}`); agaciBitir(+pid); }
    } catch {}
  }
}

// ---------- panel bağlantısı ----------
const durumBildir = (yeni) => istek('/api/uzak/merhaba', { surum: SURUM, yeni, giris, kota, kokler, klasorler: klasorler(), suren: [...new Set([...turlar.keys(), ...hazirlanan, ...kuyruk.map((o) => o.tur)])] });
function komutAl(k) {
  if (k.t === 'merhaba') return durumBildir(true).then(() => yaz('Panele bağlandı'));
  if (k.t === 'calistir') return void calistir(k); // ek inerken yeni komutlar beklemesin
  if (k.t === 'durdur') return durdur(k.tur);
}
async function baglan() {
  const kes = new AbortController();
  let nobet;
  const canli = () => { clearTimeout(nobet); nobet = setTimeout(() => kes.abort(new Error('panelden ses yok')), 60000); };
  canli();
  try {
    const y = await fetch(PANEL + '/api/uzak/akis', { headers: { Authorization: 'Bearer ' + anahtar }, redirect: 'error', signal: kes.signal });
    if (!y.ok) throw Object.assign(new Error(y.status === 401 ? 'Panel anahtarı kabul etmedi; yeniden eşleme gerekir' : 'HTTP ' + y.status), { kod: y.status });
    const coz = new TextDecoder();
    let tampon = '';
    for await (const p of y.body) {
      canli();
      tampon += coz.decode(p, { stream: true });
      const satirlar = tampon.split('\n');
      tampon = satirlar.pop();
      for (const s of satirlar) if (s.trim()) await komutAl(JSON.parse(s));
    }
    throw new Error('bağlantı kapandı');
  } finally {
    clearTimeout(nobet);
    kes.abort();
  }
}

async function calis() {
  anahtar = fs.readFileSync(yol('anahtar.txt'), 'utf8').trim();
  if (!kokler.length) throw new Error('ayar.json içinde kokler boş');
  if (!fs.existsSync(yol('panel-mcp.js'))) throw new Error('panel-mcp.js bu klasörde yok');
  sahipsizleriKapat();
  eskiEkleriSil();
  setInterval(eskiEkleriSil, 864e5);
  calisanYaz();
  yaz(`Başladı · ${os.hostname()} · Node ${process.version} · izinli klasörler: ${kokler.join(', ')}`);
  giris = await girisVar();
  if (!giris) yaz('Claude girişi görünmüyor (claude auth login)');
  const kotaSor = async () => { if (giris) { kota = await kotaAl(); if (kota) await durumBildir(false).catch(() => {}); kota = undefined; } }; // her sonuç bir kez gider
  kotaSor();
  setInterval(async () => { giris = await girisVar(); kotaSor(); }, 5 * 60000);
  setInterval(() => durumBildir(false).catch(() => {}), 60000);
  let ara = 2000;
  for (;;) {
    const basladi = Date.now();
    try { await baglan(); } catch (e) {
      yaz(`Bağlantı yok: ${e.cause?.code || e.message}`);
      if (Date.now() - basladi > 60000) ara = 2000;
      if (e.kod === 401) ara = 60000;
    }
    await bekle(ara);
    ara = Math.min(ara * 2, 10000);
  }
}

if (process.argv[2] === 'esles')
  istek('/api/uzak/esles', { kod: process.argv[3] || '' }).then(
    (y) => { fs.writeFileSync(yol('anahtar.txt'), y.anahtar, { mode: 0o600 }); console.log('Eşleme tamam, anahtar.txt yazıldı.'); },
    (e) => { console.error('Eşleme olmadı: ' + (e.cause?.code || e.message)); process.exitCode = 1; }
  );
else calis().catch((e) => { yaz('Durdu: ' + e.message); process.exit(1); });

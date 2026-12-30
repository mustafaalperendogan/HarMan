// Ayarlar: ~/.harman/ayar.json (yoksa varsayılanlar). PANEL_* ortam değişkenleri dosyadan önce gelir.
const fs = require('fs');
const os = require('os');
const path = require('path');

const VERI = process.env.PANEL_VERI || path.join(os.homedir(), '.harman');
const DOSYA = path.join(VERI, 'ayar.json');
const ev = (y) => (typeof y === 'string' && y ? path.resolve(y.replace(/^~(?=$|[\\/])/, os.homedir())) : null);

let d = {};
if (fs.existsSync(DOSYA)) {
  try { d = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch (e) { throw new Error(`${DOSYA} okunamadı: ${e.message}`); }
}
const hesaplar = Object.entries(d.hesaplar || { claude: { ad: 'Claude' } });
for (const [id, h] of hesaplar) if (h.arac && !['claude', 'codex'].includes(h.arac)) throw new Error(`ayar.json: ${id} hesabında bilinmeyen araç "${h.arac}" (claude ya da codex)`);
for (const [id] of hesaplar) if (!/^[a-z0-9-]{1,30}$/.test(id) || id === 'ev') throw new Error(`ayar.json: geçersiz hesap adı "${id}" (küçük harf, rakam ve tire; "ev" ayrılmıştır)`);

const KOK = process.env.PANEL_KOK || ev(d.klasor) || path.join(os.homedir(), 'harman-isler');
fs.mkdirSync(KOK, { recursive: true });

module.exports = {
  VERI,
  KOK, // işlerin ana klasörü; panelden yalnız bunun altındaki klasörler seçilebilir
  PORT: +process.env.PANEL_PORT || +d.port || 4780,
  CLAUDE: process.env.PANEL_CLAUDE || ev(d.claude) || path.join(os.homedir(), '.local/bin/claude'),
  CODEX: process.env.PANEL_CODEX || ev(d.codex) || path.join(os.homedir(), '.local/bin/codex'),
  AYNI_ANDA: +d.ayniAnda || 10,
  HESAPLAR: Object.fromEntries(hesaplar.map(([id, h]) => [id, { ad: String(h.ad || id), codex: h.arac === 'codex', configDir: ev(h.configDir) }])),
  IKI_DUZEY: Array.isArray(d.ikiDuzey) ? d.ikiDuzey : [], // alt klasörleri de listelenecek klasörler
  DIS_ADRES: process.env.PANEL_DIS_ADRES || d.disAdres || '',
  DOGRULAMA: ev(d.dogrulama), // kendi giriş doğrulaman (docs/GIRIS.md); boşsa kullanici.js
  AG_PORT: +(process.env.PANEL_AG_PORT || d.agPort || 0),
  AG_ADRESLER: process.env.PANEL_AG_ADRESLER ? process.env.PANEL_AG_ADRESLER.split(',').filter(Boolean) : d.agAdresler || [],
};

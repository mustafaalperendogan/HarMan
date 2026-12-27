// Olay günlüğü: ~/.harman/gunluk/YYYY-AA-GG.jsonl, satır başına bir olay. Özet: node gunluk-ozet.js [gün]
// Mesaj metni, şifre, giriş anahtarı yazılmaz; yalnız iş, olay, süre ve sayılar.
const fs = require('fs');
const path = require('path');
const SAKLA = 90; // gün
const EN_BUYUK = 50e6; // bir günün dosyası; hata döngüsü diski doldurmasın

const gun = (z = Date.now()) => new Date(z).toLocaleDateString('sv-SE'); // YYYY-AA-GG, yerel saat

module.exports = function gunlukKur(veri) {
  const KLASOR = path.join(veri, 'gunluk');
  fs.mkdirSync(KLASOR, { recursive: true, mode: 0o700 });
  let sonTemizlik = '';
  return function gunluk(olay, alanlar = {}) {
    try {
      const bugun = gun();
      const dosya = path.join(KLASOR, bugun + '.jsonl');
      if (sonTemizlik !== bugun) {
        sonTemizlik = bugun;
        const sinir = gun(Date.now() - SAKLA * 864e5);
        for (const d of fs.readdirSync(KLASOR)) if (/^\d{4}-\d\d-\d\d\.jsonl$/.test(d) && d.slice(0, 10) < sinir) fs.rmSync(path.join(KLASOR, d));
      }
      if (fs.existsSync(dosya) && fs.statSync(dosya).size > EN_BUYUK) return;
      fs.appendFileSync(dosya, JSON.stringify({ zaman: new Date().toISOString(), olay, ...alanlar }) + '\n', { mode: 0o600 });
    } catch (e) { console.error('Günlük yazılamadı:', e.message); } // günlük yüzünden panel durmasın
  };
};

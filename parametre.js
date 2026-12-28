// Ekrandan değiştirilen ayarlar: ~/.harman/parametreler.json. Kurulum ayarları (klasör, hesaplar, adres) ayar.json'dadır.
const fs = require('fs');
const path = require('path');

const VARSAYILAN = { donusSaati: '09:00', isGunleri: [1, 2, 3, 4, 5], resmiTatil: true, tatiller: [] }; // günler: 0 pazar … 6 cumartesi
const tarihMi = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t) && !Number.isNaN(Date.parse(t)) && new Date(t).toISOString().startsWith(t);

module.exports = function parametreKur({ veri, Hata }) {
  const DOSYA = path.join(veri, 'parametreler.json');
  const denetle = (g) => {
    const p = { ...VARSAYILAN, ...g };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(p.donusSaati)) throw new Hata(400, 'Dönüş saati geçersiz');
    if (!Array.isArray(p.isGunleri) || !p.isGunleri.length || !p.isGunleri.every((n) => Number.isInteger(n) && n >= 0 && n <= 6)) throw new Hata(400, 'En az bir iş günü seç');
    if (!Array.isArray(p.tatiller) || p.tatiller.length > 200 || !p.tatiller.every((t) => typeof t === 'string' && tarihMi(t))) throw new Hata(400, 'Tatil tarihi geçersiz');
    return { donusSaati: p.donusSaati, isGunleri: [...new Set(p.isGunleri)].sort(), resmiTatil: p.resmiTatil === true, tatiller: [...new Set(p.tatiller)].sort() };
  };
  let deger = VARSAYILAN;
  try { deger = denetle(JSON.parse(fs.readFileSync(DOSYA, 'utf8'))); } catch (e) { if (e.code !== 'ENOENT') console.error('parametreler.json okunamadı, varsayılanlar kullanılıyor:', e.message); }
  return {
    al: () => deger,
    yaz(g) {
      deger = denetle(g);
      fs.writeFileSync(DOSYA + '.yeni', JSON.stringify(deger, null, 1), { mode: 0o600 });
      fs.renameSync(DOSYA + '.yeni', DOSYA);
    },
  };
};

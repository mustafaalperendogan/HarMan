// Başka makinedeki ajan (Ev). Bağlantıyı o makinedeki program kurar (public/ev-baglanti.js); panel oraya bağlanmaz.
// Panel yalnız "şu turu çalıştır / durdur" der; çalışacak komuta ve izinli klasörlere evdeki program karar verir.
const fs = require('fs');
const path = require('path');
const { randomBytes, randomInt, createHash, timingSafeEqual } = require('crypto');

const KOD_SURESI = 10 * 60000;
const HARFLER = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ozet = (m) => createHash('sha256').update(m).digest();
const hata = (kod, mesaj) => Object.assign(new Error(mesaj), { kod });

module.exports = function uzakKur({ veri, gunluk, degisti }) {
  const DOSYA = path.join(veri, 'uzak.json'); // anahtarın yalnız özeti ve son bilinen klasörler
  let kayit = {};
  try { kayit = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch {}
  const yaz = () => {
    fs.writeFileSync(DOSYA + '.yeni', JSON.stringify(kayit), { mode: 0o600 });
    fs.renameSync(DOSYA + '.yeni', DOSYA);
  };
  let kod = null; // { deger, bitis, yanlis }
  let akis = null; // açık bağlantı
  let tanisti = false; // bağlantıdan sonra ilk "merhaba" geldi mi
  let giris = false; // evdeki Claude girişi
  let surum = 0; // evdeki bağlantı programının sürümü (2: dosya eki alır)

  const kapat = () => {
    if (!akis) return;
    akis.end();
    akis = null;
    tanisti = false;
  };
  setInterval(() => akis?.write('{"t":"nabiz"}\n'), 20000).unref();

  return {
    surum: () => surum,
    eslendi: () => !!kayit.anahtar,
    hazir: () => !!akis && tanisti && giris,
    bagli: () => !!akis && tanisti,
    kokler: () => kayit.kokler || [],
    klasorler: () => kayit.klasorler || [],
    klasorAl(k) {
      if (!k) {
        if (!kayit.kokler?.length) throw hata(409, 'Ev makinesinin klasörleri henüz bilinmiyor');
        return kayit.kokler[0];
      }
      if (!kayit.klasorler?.some((x) => x.yol === k)) throw hata(400, 'Klasör ev makinesindeki izinli klasörlerden değil');
      return k;
    },
    kodUret() {
      const deger = Array.from({ length: 8 }, () => HARFLER[randomInt(HARFLER.length)]).join('');
      kod = { deger, bitis: Date.now() + KOD_SURESI, yanlis: 0 };
      return { kod: deger.slice(0, 4) + '-' + deger.slice(4), dakika: KOD_SURESI / 60000 };
    },
    esles(girilen) {
      const g = String(girilen || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!kod || kod.bitis < Date.now()) throw hata(401, 'Eşleme kodu yok ya da süresi doldu. Panelden yeni kod al.');
      if (!timingSafeEqual(ozet(g), ozet(kod.deger))) {
        if (++kod.yanlis >= 5) kod = null;
        gunluk('uzak_esleme', { sonuc: 'yanlis' });
        throw hata(401, 'Eşleme kodu yanlış.');
      }
      kod = null;
      const anahtar = randomBytes(32).toString('hex');
      kayit = { anahtar: ozet(anahtar).toString('hex') };
      yaz();
      kapat(); // önceki eşleme geçersiz
      gunluk('uzak_esleme', { sonuc: 'tamam' });
      return { anahtar };
    },
    yetkili(istek) {
      const a = /^Bearer ([0-9a-f]{64})$/.exec(istek.headers.authorization || '')?.[1];
      return !!a && !!kayit.anahtar && timingSafeEqual(ozet(a), Buffer.from(kayit.anahtar, 'hex'));
    },
    akisAc(istek, yanit) {
      kapat();
      yanit.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
      yanit.write('{"t":"merhaba"}\n');
      akis = yanit;
      tanisti = false;
      gunluk('uzak_baglandi');
      istek.on('close', () => {
        if (akis !== yanit) return;
        akis = null;
        tanisti = false;
        gunluk('uzak_koptu');
        degisti();
      });
    },
    gonder(k) { akis?.write(JSON.stringify(k) + '\n'); },
    // Evin durumu: giriş var mı, hangi klasörler açık. Değiştiyse true döner.
    durumAl(g) {
      const metin = (m) => typeof m === 'string' && m.length < 1000;
      const kokler = (Array.isArray(g.kokler) ? g.kokler : []).filter(metin).slice(0, 20);
      const klasorler = (Array.isArray(g.klasorler) ? g.klasorler : []).filter((k) => metin(k?.yol) && metin(k?.ad)).slice(0, 500).map(({ yol, ad }) => ({ yol, ad }));
      const onceki = JSON.stringify([tanisti, giris, kayit.kokler, kayit.klasorler]);
      if (akis) tanisti = true;
      giris = g.giris === true;
      if (g.surum !== surum) gunluk('uzak_surum', { surum: g.surum });
      surum = Number.isInteger(g.surum) ? g.surum : 0;
      Object.assign(kayit, { kokler, klasorler });
      if (JSON.stringify([tanisti, giris, kokler, klasorler]) === onceki) return false;
      yaz();
      return true;
    },
  };
};

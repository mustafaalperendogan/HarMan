// Panele giriş: kullanıcılar bu makinede kayıtlıdır (kullanici.js). Şifre saklanmaz, log'a yazılmaz.
// Başka bir doğrulama (LDAP, SSO) eklemek için kullanici.js'teki dogrula ve surum işlevlerini değiştirmek yeterlidir.
const fs = require('fs');
const path = require('path');
const { randomBytes, createHash, timingSafeEqual } = require('crypto');

const kullanicilar = require('./kullanici.js');

const SURE = 12 * 3600e3; // “beni hatırla” seçilmezse girişin süresi (tarayıcı kapanınca da biter)
const HATIRLA = 30 * 24 * 3600e3;
const DENEME = 5; // dakikada en fazla

const ozet = (m) => createHash('sha256').update(m).digest('hex');
const hata = (kod, mesaj) => Object.assign(new Error(mesaj), { kod });

module.exports = function girisKur({ veri, port, gunluk }) {
  const DOSYA = path.join(veri, 'girisler.json'); // anahtarların yalnız özeti durur
  const IC_DOSYA = path.join(veri, 'ic-anahtar');
  const CEREZ = `panel_${port}`;

  // Orkestratörün araçları panele bu anahtarla bağlanır; dosyayı her çağrıda okurlar, açılışta yenilenir.
  const icAnahtar = randomBytes(32).toString('hex');
  fs.rmSync(IC_DOSYA, { force: true });
  fs.writeFileSync(IC_DOSYA, icAnahtar, { mode: 0o600 });

  let girisler = {};
  try { girisler = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch {} // yoksa ya da bozuksa yeniden giriş istenir
  const yaz = () => {
    fs.writeFileSync(DOSYA + '.yeni', JSON.stringify(girisler), { mode: 0o600 });
    fs.renameSync(DOSYA + '.yeni', DOSYA);
  };
  const gecerli = (k) => !!k && Object.hasOwn(girisler, k) && girisler[k].bitis > Date.now() && girisler[k].surum === kullanicilar.surum(girisler[k].kullanici);
  const cerez = (deger, saniye, https) => `${CEREZ}=${deger}; Path=/; HttpOnly; SameSite=Strict${saniye === null ? '' : `; Max-Age=${saniye}`}${https ? '; Secure' : ''}`;

  let denemeler = [];

  return {
    // İsteğin giriş kaydı (yoksa null)
    kim(istek) {
      const c = (istek.headers.cookie || '').split(/;\s*/).find((p) => p.startsWith(CEREZ + '='));
      const k = c && ozet(c.slice(CEREZ.length + 1));
      return gecerli(k) ? k : null;
    },
    gecerli,
    icMi(istek) {
      const g = Buffer.from(istek.headers.authorization || '');
      const b = Buffer.from('Bearer ' + icAnahtar);
      return g.length === b.length && timingSafeEqual(g, b);
    },
    // Doğruysa tarayıcıya verilecek çerezi döner.
    async gir({ kullanici, sifre, hatirla }, https) {
      if (typeof kullanici !== 'string' || typeof sifre !== 'string' || !kullanici.trim() || !sifre) throw hata(400, 'Kullanıcı adını ve şifreni yaz.');
      const simdi = Date.now();
      denemeler = denemeler.filter((z) => z > simdi - 60000);
      if (denemeler.length >= DENEME) throw hata(429, 'Çok fazla deneme oldu, bir dakika bekle.');
      denemeler.push(simdi);
      const ad = kullanici.trim().toLowerCase();
      const dogru = await kullanicilar.dogrula(ad, sifre);
      if (!dogru) {
        gunluk('giris_red');
        console.log('Giriş reddedildi');
        throw hata(401, 'Kullanıcı adı veya şifre hatalı.');
      }
      const anahtar = randomBytes(32).toString('hex');
      girisler = Object.fromEntries(Object.entries(girisler).filter(([k]) => gecerli(k)));
      girisler[ozet(anahtar)] = { kullanici: ad, surum: kullanicilar.surum(ad), bitis: Date.now() + (hatirla === true ? HATIRLA : SURE) };
      yaz();
      denemeler = [];
      gunluk('giris', { hatirla: hatirla === true, dis: https });
      console.log(`Giriş yapıldı: ${ad}`);
      return cerez(anahtar, hatirla === true ? HATIRLA / 1000 : null, https);
    },
    cik(k) {
      delete girisler[k];
      yaz();
      return cerez('', 0);
    },
  };
};

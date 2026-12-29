// Panele giriş: kullanıcılar bu makinede kayıtlıdır (kullanici.js). Şifre saklanmaz, log'a yazılmaz.
// ayar.json'daki dogrulama ile yerine başka bir doğrulama (LDAP, SSO) konabilir: docs/GIRIS.md
const fs = require('fs');
const path = require('path');
const { randomBytes, createHash, timingSafeEqual } = require('crypto');


const SURE = 12 * 3600e3; // “beni hatırla” seçilmezse girişin süresi (tarayıcı kapanınca da biter)
const HATIRLA = 30 * 24 * 3600e3;
const TAZE = 60e3; // art arda yenilemede hesap yeniden sorulmaz
const ARA = 12 * 3600e3; // açık kalan ekranda hesap en geç bu arayla yeniden sorulur
const DENEME = 5; // bir ziyaretçiden dakikada en fazla

const ozet = (m) => createHash('sha256').update(m).digest('hex');
const hata = (kod, mesaj) => Object.assign(new Error(mesaj), { kod });

module.exports = function girisKur({ veri, port, gunluk, dogrulama }) {
  const kullanicilar = dogrulama ? require(dogrulama)({ gunluk, hata }) : require('./kullanici.js');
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

  let denemeler = []; // { kimden, zaman }
  const suren = new Map(); // aynı anda gelen istekler tek kontrolü bekler

  return {
    // İsteğin giriş kaydı (yoksa null)
    kim(istek) {
      const c = (istek.headers.cookie || '').split(/;\s*/).find((p) => p.startsWith(CEREZ + '='));
      const k = c && ozet(c.slice(CEREZ.length + 1));
      return gecerli(k) ? k : null;
    },
    gecerli,
    bayatMi: (k) => !!kullanicilar.acikMi && !!girisler[k]?.hatirla && Date.now() - (girisler[k].dogrulandi || 0) >= ARA,
    // Doğrulama destekliyorsa hatırlanan girişte hesabı yeniden sorar; hesap kapalıysa girişi siler ve 401 atar.
    async denetle(k, acilis) {
      const g = girisler[k];
      if (!kullanicilar.acikMi || !g?.hatirla || Date.now() - (g.dogrulandi || 0) < (acilis ? TAZE : ARA)) return;
      if (!suren.has(k)) suren.set(k, Promise.resolve(kullanicilar.acikMi(g.kullanici)).finally(() => suren.delete(k)));
      if (await suren.get(k)) {
        g.dogrulandi = Date.now();
        return yaz();
      }
      gunluk('giris_kaldirildi');
      console.log('Hatırlanan giriş kaldırıldı: hesap artık kullanılamıyor');
      delete girisler[k];
      yaz();
      throw hata(401, 'Hesabın şu an kullanılamıyor.');
    },
    icMi(istek) {
      const g = Buffer.from(istek.headers.authorization || '');
      const b = Buffer.from('Bearer ' + icAnahtar);
      return g.length === b.length && timingSafeEqual(g, b);
    },
    // Doğruysa tarayıcıya verilecek çerezi döner.
    // kimden: deneme sınırı bunun için ayrı sayılır (tünelden gelende ziyaretçinin IP'si, diğerlerinde ortak).
    async gir({ kullanici, sifre, hatirla }, https, kimden = '') {
      if (typeof kullanici !== 'string' || typeof sifre !== 'string' || !kullanici.trim() || !sifre) throw hata(400, 'Kullanıcı adını ve şifreni yaz.');
      const simdi = Date.now();
      denemeler = denemeler.filter((d) => d.zaman > simdi - 60000);
      if (denemeler.filter((d) => d.kimden === kimden).length >= DENEME) throw hata(429, 'Çok fazla deneme oldu, bir dakika bekle.');
      denemeler.push({ kimden, zaman: simdi });
      const ad = kullanici.trim().toLowerCase();
      // Kendi doğrulamada izinli olmayan ad dış servise hiç sorulmaz; hata mesajı yanlış şifreyle aynıdır.
      const dogru = (!dogrulama || kullanicilar.surum(ad)) && (await kullanicilar.dogrula(ad, sifre));
      if (!dogru) {
        gunluk('giris_red');
        console.log('Giriş reddedildi');
        throw hata(401, 'Kullanıcı adı veya şifre hatalı.');
      }
      const anahtar = randomBytes(32).toString('hex');
      girisler = Object.fromEntries(Object.entries(girisler).filter(([k]) => gecerli(k)));
      girisler[ozet(anahtar)] = { kullanici: ad, surum: kullanicilar.surum(ad), hatirla: hatirla === true, dogrulandi: Date.now(), bitis: Date.now() + (hatirla === true ? HATIRLA : SURE) };
      yaz();
      denemeler = denemeler.filter((d) => d.kimden !== kimden);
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

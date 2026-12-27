// Telefona/bilgisayara bildirim (Web Push). Bildirim servisine (Google, Apple, Mozilla, Microsoft) yalnız BOŞ bir uyandırma gider;
// işin adı ve özeti gitmez. Uyanan uygulama (public/sw.js) metni giriş çereziyle panelden alır.
const fs = require('fs');
const path = require('path');
const { generateKeyPairSync, createPrivateKey, sign } = require('crypto');

const SERVIS = /^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com)$/;
const TEST = process.env.PANEL_PUSH_TEST; // yalnız denemede: sahte bildirim servisi
const b64 = (m) => Buffer.from(m).toString('base64url');
const hata = (kod, mesaj) => Object.assign(new Error(mesaj), { kod });

module.exports = function bildirimKur({ veri, gecerli, gunluk }) {
  const ANAHTAR = path.join(veri, 'bildirim-anahtar.json');
  const DOSYA = path.join(veri, 'bildirim-cihazlar.json');
  const oku = (d, yoksa) => { try { return JSON.parse(fs.readFileSync(d, 'utf8')); } catch { return yoksa; } };

  let jwk = oku(ANAHTAR);
  if (!jwk) {
    jwk = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
    fs.writeFileSync(ANAHTAR, JSON.stringify(jwk), { mode: 0o600 });
  }
  const ozel = createPrivateKey({ key: jwk, format: 'jwk' });
  const acik = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');

  let cihazlar = oku(DOSYA, {}); // adres -> giriş kaydı
  const kuyruk = new Map(); // adres -> cihazın henüz almadığı bildirimler
  const yaz = () => fs.writeFileSync(DOSYA, JSON.stringify(cihazlar), { mode: 0o600 });
  const cikar = (adres) => { delete cihazlar[adres]; kuyruk.delete(adres); yaz(); };

  async function uyandir(adres) {
    const govde = `${b64('{"typ":"JWT","alg":"ES256"}')}.${b64(JSON.stringify({ aud: new URL(adres).origin, exp: Math.floor(Date.now() / 1000) + 6 * 3600, sub: 'mailto:panel@example.com' }))}`;
    const imza = sign('sha256', Buffer.from(govde), { key: ozel, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    try {
      const y = await fetch(adres, {
        method: 'POST',
        headers: { Authorization: `vapid t=${govde}.${imza}, k=${acik}`, TTL: '43200', Urgency: 'high' },
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
      });
      gunluk('bildirim', { sonuc: y.status, servis: new URL(adres).hostname });
      if (y.status === 404 || y.status === 410) cikar(adres); // cihaz bildirimi kapatmış ya da uygulamayı silmiş
      else if (!y.ok) console.log(`Bildirim gönderilemedi: HTTP ${y.status}`);
    } catch (e) {
      gunluk('bildirim', { sonuc: String(e.cause?.code || e.message).slice(0, 100) });
      console.log(`Bildirim gönderilemedi: ${e.cause?.code || e.message}`);
    }
  }
  function ekle(adres, b) {
    kuyruk.set(adres, [...(kuyruk.get(adres) || []).filter((x) => x.is !== b.is), b].slice(-10));
    return uyandir(adres);
  }

  return {
    acik,
    gonder(b) {
      for (const [adres, kim] of Object.entries(cihazlar)) {
        // Girişin süresi dolduysa cihaz son kez uyandırılır; metni alamaz, "yeniden gir" der.
        if (gecerli(kim)) ekle(adres, b);
        else uyandir(adres).then(() => cikar(adres));
      }
    },
    abone(adres, kim, deneme) {
      let u;
      try { u = new URL(adres); } catch { throw hata(400, 'Geçersiz bildirim adresi'); }
      if (!(u.protocol === 'https:' && !u.port && SERVIS.test(u.hostname)) && !(TEST && u.origin === TEST)) throw hata(400, 'Bu tarayıcının bildirim servisi desteklenmiyor');
      if (!Object.hasOwn(cihazlar, adres) && Object.keys(cihazlar).length >= 10) cikar(Object.keys(cihazlar)[0]);
      cihazlar[adres] = kim;
      yaz();
      if (deneme) ekle(adres, { is: '', baslik: 'Bildirimler açık', metin: 'Bir rençber seni beklediğinde ya da işi bitince burada görürsün.' });
    },
    birak: cikar,
    cikis(kim) { for (const [adres, k] of Object.entries(cihazlar)) if (k === kim) cikar(adres); },
    al(adres, kim) {
      if (cihazlar[adres] !== kim) return [];
      const l = kuyruk.get(adres) || [];
      kuyruk.delete(adres);
      return l;
    },
  };
};

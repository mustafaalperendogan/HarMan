// Mesaja eklenen dosyalar: ~/.harman/ekler/<numara>/<dosya adı> (+ bilgi.json). Ajan dosyayı yolundan açar.
const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { pipeline } = require('stream/promises');

const EN_BUYUK = 50 * 1024 * 1024;
const EN_COK = 10; // bir mesajda
const GUN = 864e5;
const NUMARA = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
// Tarayıcıda açılabilen türler; kalanı yalnız indirilir (yüklenen bir sayfa panelin içinde çalışmasın).
const ACILIR = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', weba: 'audio/webm' };
const hata = (kod, mesaj) => Object.assign(new Error(mesaj), { kod });
const uzanti = (ad) => path.extname(ad).slice(1).toLowerCase();

function temizAd(ad) {
  const t = String(ad || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, '_').replace(/^[.\s]+|[.\s]+$/g, '');
  const u = path.extname(t).slice(0, 12);
  return (path.basename(t, path.extname(t)).slice(0, 100) || 'dosya') + u;
}
const boyYaz = (b) => (b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1024 / 1024).toFixed(1) + ' MB');

module.exports = function eklerKur(veri) {
  const KLASOR = path.join(veri, 'ekler');
  fs.mkdirSync(KLASOR, { recursive: true, mode: 0o700 });
  const klasor = (id) => path.join(KLASOR, id);
  const bilgi = (id) => {
    if (!NUMARA.test(String(id))) throw hata(404, 'Dosya bulunamadı');
    try { return JSON.parse(fs.readFileSync(path.join(klasor(id), 'bilgi.json'), 'utf8')); } catch { throw hata(404, 'Eklenen dosya bulunamadı, yeniden ekle'); }
  };
  const yol = (b) => path.join(klasor(b.id), b.ad);

  return {
    yol,
    async yukle(istek, ad) {
      if (+istek.headers['content-length'] > EN_BUYUK) throw hata(413, 'Dosya çok büyük, en fazla 50 MB');
      const b = { id: randomUUID(), ad: temizAd(ad), boy: 0 };
      if (b.ad === 'bilgi.json') b.ad = 'bilgi_.json';
      b.tur = (ACILIR[uzanti(b.ad)] || '').split('/')[0] || 'dosya'; // image | audio | dosya
      fs.mkdirSync(klasor(b.id), { mode: 0o700 });
      try {
        await pipeline(istek, async function* (kaynak) {
          for await (const p of kaynak) {
            if ((b.boy += p.length) > EN_BUYUK) throw hata(413, 'Dosya çok büyük, en fazla 50 MB');
            yield p;
          }
        }, fs.createWriteStream(yol(b), { mode: 0o600 }));
        if (!b.boy) throw hata(400, 'Dosya boş');
        fs.writeFileSync(path.join(klasor(b.id), 'bilgi.json'), JSON.stringify(b), { mode: 0o600 });
      } catch (e) {
        fs.rmSync(klasor(b.id), { recursive: true, force: true });
        throw e.kod && typeof e.kod === 'number' ? e : hata(400, 'Dosya yüklenemedi');
      }
      return b;
    },
    // Mesaja eklenecek dosyaları doğrular.
    al(idler) {
      if (idler === undefined) return [];
      if (!Array.isArray(idler) || idler.length > EN_COK) throw hata(400, `Bir mesaja en fazla ${EN_COK} dosya eklenir`);
      return [...new Set(idler)].map(bilgi);
    },
    // Ajana giden metnin sonuna eklenen liste. Uzaktaki ajanda yolu oradaki program yazar.
    metin: (l, uzakta) => l.length ? `\n\nKullanıcının bu mesaja eklediği dosyalar (gerekiyorsa aç ve incele):\n${l.map((b) => `- ${uzakta ? `{{ek:${b.id}}}` : yol(b)} (${boyYaz(b.boy)}${b.tur === 'audio' ? ', ses kaydı' : ''})`).join('\n')}` : '',
    gonder(yanit, id) {
      const b = bilgi(id);
      const tur = ACILIR[uzanti(b.ad)];
      yanit.writeHead(200, {
        'Content-Type': tur || 'application/octet-stream', 'Content-Length': b.boy, 'Content-Security-Policy': "default-src 'none'; sandbox",
        'Content-Disposition': `${tur ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(b.ad).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16))}`,
      });
      fs.createReadStream(yol(b)).on('error', () => yanit.destroy()).pipe(yanit);
    },
    // Hiçbir işe bağlı olmayanlar silinir: gönderilmemişler 1 gün, silinmiş işlerinkiler 30 gün sonra.
    temizle(bagli, gonderilmis) {
      for (const id of fs.readdirSync(KLASOR)) {
        if (!NUMARA.test(id) || bagli.has(id)) continue;
        const yas = Date.now() - fs.statSync(klasor(id)).mtimeMs;
        if (yas > (gonderilmis.has(id) ? 30 : 1) * GUN) fs.rmSync(klasor(id), { recursive: true, force: true });
      }
    },
  };
};

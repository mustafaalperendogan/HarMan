// OpenAI uyumlu API'lere istek (Chat Completions). fetch yerine http/https: uzun süren cevapta 5 dakika sınırı yoktur ve yönlendirme izlenmez.
const http = require('http');
const https = require('https');

const EN_BUYUK = 64 * 1024 * 1024;
const openrouterMi = (adres) => { try { return new URL(adres).hostname === 'openrouter.ai'; } catch { return false; } };
const ACIKLAMA = {
  401: 'API anahtarı geçersiz.', 402: 'API hesabında yeterli bakiye yok ya da anahtarın harcama sınırı doldu.', 403: 'API bu isteğe izin vermedi.',
  404: 'Adres ya da model bulunamadı.', 408: 'API zamanında cevap vermedi.', 413: 'Konuşma bu model için çok uzun.', 429: 'API istek sınırı doldu, biraz sonra tekrar dene.',
};
const ozel = (h) => h === 'localhost' || h === '[::1]' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d/.test(h);

// Adresi düzenler; geçersizse null. Anahtar şifresiz gitmesin diye http yalnız yerel ağda kabul edilir.
function adresDuzelt(metin) {
  let u;
  try { u = new URL(String(metin || '').trim()); } catch { return null; }
  if (u.username || u.password || u.search || u.hash || !(u.protocol === 'https:' || (u.protocol === 'http:' && ozel(u.hostname)))) return null;
  return (u.origin + u.pathname).replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '');
}

// Cevabı JSON olarak döner. Hatada kod, yeniden (tekrar denenebilir mi) ve bekle (sn) alanları olan hata atar.
function apiIstek({ adres, anahtar }, yol, govde, { sure = 15 * 60e3, sinyal } = {}) {
  return new Promise((coz, red) => {
    const temiz = (m) => (anahtar ? String(m).split(anahtar).join('[anahtar]') : String(m)).slice(0, 500);
    const hata = (mesaj, ek) => red(Object.assign(new Error(temiz(mesaj)), ek));
    const u = new URL(adres + yol);
    const veri = govde && JSON.stringify(govde);
    const istek = (u.protocol === 'https:' ? https : http).request(u, {
      method: veri ? 'POST' : 'GET', signal: sinyal,
      headers: { Accept: 'application/json', 'User-Agent': 'HarMan', ...(anahtar && { Authorization: 'Bearer ' + anahtar }), ...(veri && { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(veri) }) },
    }, (yanit) => {
      const parca = [];
      let boy = 0;
      yanit.on('data', (p) => { if ((boy += p.length) > EN_BUYUK) istek.destroy(new Error('Cevap çok büyük')); else parca.push(p); });
      yanit.on('error', (e) => hata('Bağlantı koptu: ' + e.message, { yeniden: true }));
      yanit.on('end', () => {
        clearTimeout(zaman);
        const metin = Buffer.concat(parca).toString('utf8');
        let j;
        try { j = JSON.parse(metin); } catch {}
        const h = j?.error || j?.choices?.[0]?.error;
        const kod = yanit.statusCode >= 400 ? yanit.statusCode : h ? +h.code || 502 : 200;
        if (kod !== 200 || !j) {
          const ham = h?.metadata?.raw;
          const ayrinti = [typeof h === 'string' ? h : h?.message, typeof ham === 'string' ? ham : ''].filter(Boolean).join(' · ') || (j ? '' : 'JSON olmayan cevap');
          const gunluk = kod === 429 && /per-day/.test(ayrinti); // beklemekle geçmez
          return hata([gunluk ? 'Günlük ücretsiz istek sınırı doldu. Yarın dene, ücretli bir model seç ya da API hesabına kredi yükle.' : ACIKLAMA[kod] || (kod >= 500 ? 'API şu an cevap veremiyor.' : `API hatası (${kod}).`), !gunluk && ayrinti].filter(Boolean).join(' '), { kod, yeniden: !gunluk && ([408, 409, 429].includes(kod) || kod >= 500), bekle: +yanit.headers['retry-after'] || 0 });
        }
        coz(j);
      });
    });
    const zaman = setTimeout(() => istek.destroy(new Error('zaman aşımı')), sure);
    istek.on('error', (e) => { clearTimeout(zaman); hata('API’ye ulaşılamadı: ' + (e.message || e.code), { yeniden: !sinyal?.aborted }); });
    istek.end(veri);
  });
}
module.exports = { apiIstek, adresDuzelt, openrouterMi };

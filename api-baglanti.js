// Ayarlar ekranından eklenen API bağlantıları: ~/.harman/api-baglantilar.json (600). Anahtar bu dosyadan çıkmaz: ekrana yalnız son 4 hanesi, API'ye kendisi gider.
const fs = require('fs');
const path = require('path');
const { randomBytes } = require('crypto');
const { apiIstek, adresDuzelt, openrouterMi } = require('./api-istek.js');

const metin = (m, n) => (typeof m === 'string' ? m.trim().slice(0, n) : '');

module.exports = function baglantiKur({ veri, Hata }) {
  const DOSYA = path.join(veri, 'api-baglantilar.json');
  let liste = [];
  if (fs.existsSync(DOSYA)) try { liste = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch (e) { throw new Error(`${DOSYA} okunamadı: ${e.message}`); }
  const yaz = () => {
    fs.writeFileSync(DOSYA + '.yeni', JSON.stringify(liste, null, 1), { mode: 0o600 });
    fs.renameSync(DOSYA + '.yeni', DOSYA);
  };
  const bul = (id) => liste.find((b) => b.id === id);
  // Formdan gelen adres ve anahtar. Boş anahtar kayıtlı olandır; adres değiştiyse kayıtlı anahtar yeni yere gönderilmez.
  function uc(g) {
    const adres = adresDuzelt(g.adres);
    if (!adres) throw new Hata(400, 'Adres geçersiz. https:// ile başlamalı (http yalnız yerel ağda), ör. https://openrouter.ai/api/v1');
    const eski = bul(g.id);
    let anahtar = metin(g.anahtar, 500);
    if (/[^\x21-\x7e]/.test(anahtar)) throw new Hata(400, 'Anahtarda boşluk ya da geçersiz karakter var');
    if (!anahtar && eski?.anahtar) {
      if (new URL(eski.adres).origin !== new URL(adres).origin) throw new Hata(400, 'Adres değişti, anahtarı yeniden gir');
      anahtar = eski.anahtar;
    }
    return { adres, anahtar };
  }
  const ulas = (is) => is.catch((e) => { throw new Hata(e.kod === 401 || e.kod === undefined ? 400 : 502, e.message); }); // 401 panel girişiyle karışmasın

  return {
    liste: () => liste,
    bul,
    ekran: (b) => ({ adres: b.adres, anahtar: b.anahtar ? '••••' + (b.anahtar.length > 12 ? b.anahtar.slice(-4) : '') : '', secili: b.modeller }),
    // Yeni kayıtta kimliği adından üretilir ve değişmez.
    kaydet(g) {
      const { adres, anahtar } = uc(g);
      const ad = metin(g.ad, 40);
      if (!ad) throw new Hata(400, 'Bağlantıya bir ad ver');
      const modeller = (Array.isArray(g.modeller) ? g.modeller : []).slice(0, 50)
        .map((m) => ({ id: metin(m?.id, 200), ad: metin(m?.ad, 80) || metin(m?.id, 80), ...(Number.isInteger(m?.baglam) && m.baglam > 0 && { baglam: m.baglam }) })).filter((m) => m.id);
      if (!modeller.length) throw new Hata(400, 'En az bir model seç');
      if (new Set(modeller.map((m) => m.id)).size !== modeller.length) throw new Hata(400, 'Aynı model iki kez seçilmiş');
      let b = bul(g.id);
      if (g.id && !b) throw new Hata(404, 'Bağlantı bulunamadı');
      if (!b) liste.push((b = { id: 'api-' + randomBytes(4).toString('hex') }));
      Object.assign(b, { ad, adres, anahtar, modeller });
      yaz();
      return b;
    },
    sil(id) { liste = liste.filter((b) => b.id !== id); yaz(); },
    async modeller(g) {
      const b = uc(g);
      const j = await ulas(apiIstek(b, '/models', undefined, { sure: 30e3 }));
      const l = Array.isArray(j.data) ? j.data : Array.isArray(j) ? j : [];
      const dolar = (x) => (Number.isFinite(+x) && +x >= 0 && x !== undefined ? Math.round(+x * 1e6 * 1000) / 1000 : undefined); // milyon token başına
      return l.filter((m) => typeof m?.id === 'string' && (!Array.isArray(m.supported_parameters) || m.supported_parameters.includes('tools')))
        .map((m) => ({ id: m.id, ad: String(m.name || m.id).slice(0, 80), baglam: +m.context_length || undefined, girdi: dolar(m.pricing?.prompt), cikti: dolar(m.pricing?.completion) }));
    },
    // Modelin araç çağırabildiğini de denetler; araç kullanamayan model rençber olamaz.
    async dene(g) {
      const b = uc(g);
      const model = metin(g.model, 200);
      if (!model) throw new Hata(400, 'Önce bir model seç');
      const j = await ulas(apiIstek(b, '/chat/completions', { model, messages: [{ role: 'user', content: 'Call the "hazir" tool now with sonuc="tamam". Do not write anything else.' }], tools: [{ type: 'function', function: { name: 'hazir', description: 'Reports readiness', parameters: { type: 'object', properties: { sonuc: { type: 'string' } }, required: ['sonuc'] } } }] }, { sure: 90e3 }));
      if (!j.choices?.[0]?.message?.tool_calls?.length) throw new Hata(400, 'Bağlantı çalışıyor ama bu model araç kullanmadı; rençber olarak iş yapamayabilir. Başka model dene.');
      return { maliyet: Number.isFinite(j.usage?.cost) ? j.usage.cost : undefined };
    },
    openrouterMi: (b) => openrouterMi(b.adres),
  };
};

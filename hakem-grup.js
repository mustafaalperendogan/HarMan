// Grup hakemi: bölünmüş işin bütün parçaları bitince sonucu bir bütün olarak denetler, her hatayı sorumlu rençbere gönderir.
// Ayar ve durum grubun kaydındadır (g.hakem). Hakemin kartında is.hakemlik = 'grup:<grup no>'. Tek iş hakemi: hakem.js
const { kararAl, bulguMetni, ozetYaz, kararYazisi, sorulariAl, kirp, araclarMetni, SORU_KURALI, DUZELTME_KURALI, ARAC, EN_COK_SORU } = require('./hakem.js');

const ONEK = 'grup:';
const sade = (m) => String(m || '').trim().toLocaleLowerCase('tr');

module.exports = function grupHakemiKur({ isler, Hata, grup, mesajlar, mesajEkle, mesajGonder, yeniIs, girisVarMi, surecDurdur, calisiyorMu, uzakMi, ekMetni, apiMi, gunluk }) {
  const gruplar = () => grup.hepsi().filter((g) => g.hakem);
  const hakemi = (g) => isler.find((b) => b.id === g.hakem?.isId);
  const grubu = (ref) => gruplar().find((g) => g.hakem.isId === ref.id && ref.hakemlik === ONEK + g.id);
  const uyeBul = (g, isim) => { const u = grup.uyeler(g); return u.find((is) => sade(is.isim) === sade(isim)) || u.find((is) => sade(is.ad) === sade(isim)) || u[0]; };
  const imza = (ref) => `Grup hakemi ${ref.isim}`;
  const kayit = (g, kimden, kime, metin) => { g.hakem.kayit = [...(g.hakem.kayit || []), { zaman: Date.now(), kimden, kime, metin: kirp(String(metin).trim(), 500) }].slice(-20); };
  const yeniMesajlar = (g, is) => mesajlar(is).slice(g.hakem.mesajNo?.[is.id] || 0);
  const isaretle = (g, is) => { (g.hakem.mesajNo ||= {})[is.id] = mesajlar(is).length; };

  // ilk: hakem işi ilk kez görüyor. Sonradan katılan parça da baştan anlatılır.
  function istem(g, ilk) {
    const h = g.hakem;
    const u = grup.uyeler(g);
    const pay = Math.floor(48000 / u.length); // parça başına metin
    const parca = u.map((is) => {
      const l = ilk ? mesajlar(is) : yeniMesajlar(g, is);
      const istek = l.filter((m) => m.kim === 'sen' || m.kim === 'ork').map((m) => m.metin + (m.ekler?.length ? ekMetni(m.ekler) : '')).join('\n\n---\n\n');
      const cevap = l.filter((m) => m.kim === 'ajan').slice(-4).map((m) => m.metin).join('\n\n---\n\n');
      return `===== PARÇA: ${is.ad} · SORUMLU AJAN: ${is.isim} =====\nKlasör: ${is.klasor}\nAdımlar: ${is.adimlar.map((a) => (a.bitti ? '[x] ' : '[ ] ') + a.ad).join('; ') || '-'}\n\n${istek ? `KULLANICININ ${ilk ? 'İSTEKLERİ' : 'YENİ MESAJLARI'}:\n${kirp(istek, pay * 0.4)}\n\n` : ''}SON CEVAPLARI:\n${kirp(cevap, pay * 0.4) || '(yeni cevap yok)'}\n\nÇALIŞTIRDIĞI ARAÇLAR (kısaltılmış):\n${kirp(araclarMetni(l, 60, 180), pay * 0.2) || '-'}`;
    });
    return [
      ilk ? `“${g.ad}” işi ${u.length} parçaya bölündü ve hepsi bitti. İşin BÜTÜNÜNÜ denetle: parçalar birlikte kullanıcının isteğini karşılıyor mu, aralarında çelişki, boşluk, tekrar ya da birbirini bozan değişiklik var mı? Parçaların kendi içindeki ciddi hataları da bildir.`
        : h.tur === 1 ? `“${g.ad}” işinin bütününü yeniden denetle; aşağıda son baktığından beri yapılanlar var. Önceki bulgun varsa hâlâ geçerli mi, bak.`
        : `Ajanlar bulgularına cevap verdi (${h.tur}. tur). Önceki her bulgunu yeniden kontrol et: düzelmiş mi, itirazı haklı mı? Düzeltmeler başka parçayı bozmuş mu? Yalnız hâlâ geçerli olanları bildir.`,
      `Her bulguda kime alanına, düzeltecek ajanın ismini yaz: ${u.map((is) => `${is.isim} (${is.ad})`).join(', ')}. İki ajanı ilgilendiren hatayı her biri için ayrı yaz.`,
      !ilk && h.bulgular?.length && `ÖNCEKİ BULGULARIN:\n${bulguMetni(h.bulgular)}`,
      h.not && `KULLANICININ HAKEME NOTU (buna özellikle bak):\n${h.not}`,
      ...parca,
    ].filter(Boolean).join('\n\n');
  }

  function olmadi(g, neden) {
    const ref = hakemi(g);
    g.hakem.durum = 'hata';
    kayit(g, 'Grup hakemi', 'grup', `Denetleyemedi: ${neden}`);
    gunluk('hakem', { grup: g.id, ne: 'olmadi' });
    if (ref) { Object.assign(ref, { durum: 'takildi', ozet: `Grubu denetleyemedi: ${neden}`.slice(0, 300), secenekler: ['Yeniden denetle'], zaman: Date.now() }); mesajEkle(ref, 'hata', neden); }
  }
  // Süren denetimi keser; parçalara dokunmaz.
  function kes(g) {
    const h = g.hakem;
    if (!['denetliyor', 'soruyor'].includes(h?.durum)) return;
    const ref = hakemi(g);
    if (h.durum === 'denetliyor' && ref) surecDurdur(ref);
    else if (ref) Object.assign(ref, { durum: 'bitti', ozet: 'Denetim yarıda kesildi.', secenekler: [] });
    delete h.sorulan;
    Object.assign(h, { durum: 'bekliyor', yeni: true });
  }

  function denetle(g) {
    const h = g.hakem;
    const u = grup.uyeler(g);
    if (h.durum === 'duzeltiyor') for (const is of u) { const c = h.duzelten?.includes(is.id) && yeniMesajlar(g, is).filter((m) => m.kim === 'ajan').at(-1); if (c) kayit(g, is.isim, 'Grup hakemi', c.metin); }
    Object.assign(h, { tur: (h.tur || 0) + 1, durum: 'denetliyor', yeni: false });
    for (const k of ['hatirlatildi', 'soru', 'duzelten', 'sorulan']) delete h[k];
    gunluk('hakem', { grup: g.id, ne: 'basladi', tur: h.tur });
    try {
      if (u.some(uzakMi)) throw new Hata(400, 'grupta Ev’de çalışan parça var, hakem o makinenin dosyalarını göremez');
      if (!girisVarMi(h.hesap)) throw new Hata(400, 'hakemin hesabında giriş yok ya da bağlantısı kaldırılmış');
      const ref = hakemi(g);
      const metin = `Bütün parçalar bitti, “${g.ad}” işini denetle (${h.tur}. tur)`;
      const m = istem(g, !ref?.oturumVar);
      u.forEach((is) => isaretle(g, is));
      if (ref) mesajGonder(ref, metin, 'arkadas', [], { istem: m, ek: { kimden: 'HarMan' } });
      else {
        const klasor = u.every((is) => is.klasor === u[0].klasor) ? u[0].klasor : '';
        yeniIs({ ad: `Grup hakemi: ${g.ad}`.slice(0, 80), metin, hesap: h.hesap, model: h.model, caba: h.caba, klasor }, { kaynak: 'hakem', hakemlik: ONEK + g.id }, { istem: m, ek: { kimden: 'HarMan' } }, undefined, (y) => { h.isId = y.id; });
      }
    } catch (e) { olmadi(g, e.message); }
  }

  // Ciddi hatası olan her rençbere kendi bulguları gider; hepsi bitince yeniden denetlenir.
  function dagit(g) {
    const h = g.hakem;
    const ref = hakemi(g);
    const pay = new Map();
    for (const b of h.bulgular) { const is = uyeBul(g, b.kime); pay.set(is, [...(pay.get(is) || []), b]); }
    const hedef = [...pay].filter(([, l]) => l.some((b) => b.onem === 'ciddi'));
    h.durum = 'duzeltiyor';
    h.duzelten = hedef.map(([is]) => is.id);
    Object.assign(ref, { durum: 'ajan_bekliyor', ozet: `${hedef.map(([is]) => is.isim).join(', ')} düzeltiyor, sonra yeniden bakacak`, secenekler: [], zaman: Date.now() });
    for (const [is, l] of hedef) {
      kayit(g, imza(ref), is.isim, l.map((b) => `- ${b.sorun}`).join('\n'));
      const m = mesajlar(is).length;
      mesajGonder(is, `İşin bütününü denetledi (${h.tur}. tur). Sana düşen:\n\n${bulguMetni(l)}`, 'arkadas', [], { ek: { kimden: imza(ref) }, istem: `[GRUP HAKEMİNDEN, kullanıcıdan değil. Kullanıcı bölünen işin bütününe, bulunan hatalar düzeltilsin diye bir hakem atadı. ${DUZELTME_KURALI}]\n${bulguMetni(l)}\n\nYalnız kendi parçanı düzelt; başka parçayı ilgilendiren bir değişiklik gerekiyorsa o arkadaşına yaz. Her bulguyu kendin kontrol et. Doğruysa düzelt; yanlışsa düzeltme, nedenini kanıtıyla yaz. Kullanıcı onayı gereken bir iş çıkarsa önce kullanıcıya sor. Sonunda her bulgu için ne yaptığını kısaca yaz ve durumunu bildir; hakem yeniden bakacak.` });
      (h.mesajNo ||= {})[is.id] = m + 1;
    }
  }

  // Grup hakeminin turu bitti; grubun hakemi değilse false.
  function sonuc(ref, { karar: ham, soru, tamam, durdu, neden }) {
    if (!String(ref.hakemlik).startsWith(ONEK)) return false;
    if (durdu) Object.assign(ref, { durum: 'bitti', ozet: 'Denetim yarıda kesildi.', secenekler: [] });
    const g = grubu(ref);
    if (g?.hakem.durum !== 'denetliyor') return true;
    const h = g.hakem;
    if (durdu) { if (!ref.bekleyen.length) Object.assign(h, { durum: 'bekliyor', yeni: false }); return true; } // “Şimdi denetle” ile sürer
    if (!tamam) { olmadi(g, neden); return true; }
    if (ref.bekleyen.length) return true;
    const karar = kararAl(ham);
    const sorular = karar ? [] : sorulariAl(soru);
    const uyar = (metin, istem) => mesajGonder(ref, metin, 'arkadas', [], { ek: { kimden: 'HarMan' }, istem });
    if (sorular.length) {
      h.soru = (h.soru || 0) + 1;
      if (h.soru > EN_COK_SORU) uyar('Soru hakkı bitti', `Bu denetimde soru hakkın bitti. Elindeki bilgiyle ${ARAC} aracını çağır; doğrulayamadığını dogrulanamayan listesine yaz.`);
      else sor(g, ref, uyeBul(g, soru.kime), sorular);
    } else if (!karar) {
      if (h.hatirlatildi) olmadi(g, 'karar bildirmedi. Başka bir model dene.');
      else { h.hatirlatildi = true; uyar('Karar gelmedi, aracı çağırman gerekiyor', `Kararını ${ARAC} aracıyla bildirmedin. İncelemene göre şimdi çağır.`); }
    } else kararVer(g, ref, karar);
    return true;
  }
  function kararVer(g, ref, karar) {
    const h = g.hakem;
    const ozet = ozetYaz(karar);
    Object.assign(h, { puan: karar.puan, bulgular: karar.bulgular, acik: karar.dogrulanamayan.length });
    gunluk('hakem', { grup: g.id, ne: 'karar', tur: h.tur, puan: karar.puan, ciddi: karar.ciddi, bulgu: karar.bulgular.length });
    kayit(g, imza(ref), 'grup', `${ozet} (${h.tur}. tur)`);
    mesajEkle(ref, 'ajan', kararYazisi(karar, h.tur, apiMi(ref.hesap) && ref.sonModel));
    if (!karar.ciddi) {
      h.durum = 'gecti';
      return Object.assign(ref, { durum: 'bitti', ozet, secenekler: [], zaman: Date.now() });
    }
    if (h.tur < h.enCok) return dagit(g);
    h.durum = 'sinir';
    Object.assign(ref, { durum: 'onay_bekliyor', ozet: `${h.tur} turda da ciddi hata kaldı (${ozet}). Ne yapılsın? İşi böyle bırakmak için “Bitti”ye bas.`, secenekler: ['Bulguları düzelt'], zaman: Date.now() });
  }

  function sor(g, ref, is, sorular) {
    const h = g.hakem;
    const liste = sorular.map((s, n) => `${n + 1}. ${s}`).join('\n');
    Object.assign(h, { durum: 'soruyor', sorulan: { id: is.id, ozet: is.ozet, adimlar: is.adimlar } });
    kayit(g, imza(ref), is.isim, `Bilgi istiyor:\n${liste}`);
    Object.assign(ref, { durum: 'ajan_bekliyor', ozet: `${is.isim} adlı rençberden bilgi bekliyor`, secenekler: [], zaman: Date.now() });
    const n = mesajlar(is).length;
    mesajGonder(is, `Denetlemek için bilgi istiyor:\n${liste}`, 'arkadas', [], { ek: { kimden: imza(ref) }, istem: `[GRUP HAKEMİNDEN, kullanıcıdan değil. ${SORU_KURALI[0]}]\n${liste}\n\n${SORU_KURALI[1]}` });
    (h.mesajNo ||= {})[is.id] = n + 1; // sorunun kendisi hakeme geri gitmez
  }
  function cevapla(g, is) {
    const h = g.hakem;
    const ref = hakemi(g);
    const l = yeniMesajlar(g, is);
    const cevap = l.filter((m) => m.kim === 'ajan').map((m) => m.metin).join('\n\n');
    kayit(g, is.isim, 'Grup hakemi', cevap || '(cevap yok)');
    Object.assign(is, { ozet: h.sorulan.ozet, adimlar: h.sorulan.adimlar, durum: 'bitti', secenekler: [] });
    isaretle(g, is);
    delete h.sorulan;
    h.durum = 'denetliyor';
    if (!ref) return olmadi(g, 'hakemin kartı silinmiş.');
    mesajGonder(ref, `${is.isim} sorularını cevapladı`, 'arkadas', [], { ek: { kimden: 'HarMan' }, istem: `${is.isim} sorularına cevap verdi. Denetime kaldığın yerden devam et; kararını ${ARAC} ile bildir.\n\nCEVABI:\n${kirp(cevap, 20000) || '-'}\n\nBUNUN İÇİN ÇALIŞTIRDIĞI ARAÇLAR:\n${araclarMetni(l, 40, 400) || '-'}` });
  }

  const hazir = (g) => { const u = grup.uyeler(g); return u.some((is) => is.durum === 'bitti') && u.every((is) => ['bitti', 'iptal'].includes(is.durum) && !calisiyorMu(is) && !is.bekleyen.length && !is.telefon); };
  return {
    ONEK, kes, denetle, sonuc, hakemi, grubu, hazir,
    ata(g, { hesap, model, caba, not, enCok }) {
      const eski = g.hakem;
      if (eski) kes(g);
      const ayni = eski && eski.hesap === hesap && (eski.model || '') === (model || '') && hakemi(g);
      if (eski && !ayni) this.birak(g);
      g.hakem = { hesap, ...(model && { model }), ...(caba && { caba }), ...(not && { not }), enCok, tur: 0, durum: 'bekliyor', yeni: true, ...(eski?.kayit && { kayit: eski.kayit }), ...(ayni && { isId: eski.isId, mesajNo: eski.mesajNo, bulgular: eski.bulgular }) };
      this.bak(g);
    },
    birak(g) {
      if (!g.hakem) return;
      kes(g);
      const ref = hakemi(g);
      if (ref) { ref.arsiv = true; if (ref.durum !== 'calisiyor') Object.assign(ref, { durum: 'bitti', secenekler: [] }); }
      delete g.hakem;
    },
    silindi(ref) {
      const g = grubu(ref);
      if (!g) return;
      kes(g);
      for (const k of ['isId', 'mesajNo', 'bulgular']) delete g.hakem[k];
      Object.assign(g.hakem, { durum: 'bekliyor', yeni: false }); // kendiliğinden yeniden başlamasın
    },
    // Bütün parçalar bitti ve denetlenecek yeni bir şey varsa hakem çağrılır.
    bak(g) {
      const h = g?.hakem;
      if (h && !['denetliyor', 'soruyor'].includes(h.durum) && (h.durum === 'duzeltiyor' || h.yeni) && hazir(g)) denetle(g);
    },
    // Üyenin turu bitti. Grup hakeminin sorusunu cevapladıysa true: parçanın kendi hakemi bunu ayrıca denetlemez.
    turBitti(is, aracSayisi) {
      const g = is.grup && gruplar().find((x) => x.id === is.grup);
      if (!g) return false;
      const h = g.hakem;
      if (h.durum === 'soruyor' && h.sorulan?.id === is.id) {
        if (['bitti', 'sira_sende'].includes(is.durum) && !is.bekleyen.length) cevapla(g, is);
        return true; // onay bekliyorsa önce kullanıcı
      }
      if (aracSayisi) h.yeni = true;
      return false;
    },
    kullaniciYazdi(is) {
      const g = is.grup && gruplar().find((x) => x.id === is.grup);
      if (!g) return;
      kes(g);
      if (g.hakem.durum !== 'duzeltiyor') g.hakem.durum = 'bekliyor';
      g.hakem.tur = 0;
      const ref = hakemi(g);
      if (ref?.durum === 'onay_bekliyor' || ref?.durum === 'takildi') Object.assign(ref, { durum: 'ajan_bekliyor', ozet: 'Parçalar bitince yeniden bakacak', secenekler: [] });
    },
    // Hakem kartındaki hazır cevaplar hakeme gitmez, döngüyü sürdürür.
    dugme(ref, metin) {
      const g = String(ref.hakemlik).startsWith(ONEK) && grubu(ref);
      if (!g) return false;
      if (metin === 'Bulguları düzelt' && g.hakem.durum === 'sinir') { g.hakem.tur = 0; dagit(g); return true; }
      if (metin === 'Yeniden denetle' && g.hakem.durum === 'hata') {
        if (!hazir(g)) throw new Hata(409, 'Bütün parçalar bitince denetlenebilir');
        g.hakem.tur = 0;
        denetle(g);
        return true;
      }
      return false;
    },
    // Yazışma: hakemin kendi konuşması ve rençberlerin ona verdiği cevaplar.
    yazisma(g) {
      const l = [];
      for (const is of isler.filter((b) => b.grup === g.id)) {
        let hakeme = false;
        for (const m of mesajlar(is)) {
          if (m.kim === 'arkadas' && String(m.kimden).startsWith('Grup hakemi ')) { hakeme = true; l.push({ taraf: 'hakem', kimden: m.kimden, kime: is.isim, metin: m.metin, zaman: m.zaman }); }
          else if (['sen', 'ork', 'arkadas'].includes(m.kim)) hakeme = false;
          else if (hakeme && m.kim === 'ajan') l.push({ taraf: 'rencber', kimden: is.isim, metin: m.metin, zaman: m.zaman });
        }
      }
      const ref = hakemi(g);
      for (const m of ref ? mesajlar(ref) : []) {
        if (m.kim === 'arkadas' || m.kim === 'hata') l.push({ taraf: 'olay', metin: m.metin, zaman: m.zaman });
        else if (m.kim === 'ajan') l.push({ taraf: 'hakem', kimden: imza(ref), metin: m.metin, zaman: m.zaman, not: true });
        else if (m.kim === 'sen') l.push({ taraf: 'sen', metin: m.metin, zaman: m.zaman });
      }
      return l.sort((a, b) => a.zaman - b.zaman).slice(-300);
    },
    toparla() {
      for (const g of gruplar()) {
        if (g.hakem.durum === 'denetliyor' && !hakemi(g)?.bekleyen.length) olmadi(g, 'panel yeniden başladı.');
        else if (g.hakem.durum === 'soruyor') kes(g);
      }
    },
  };
};

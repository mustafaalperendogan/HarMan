// İş günü hesabı. Hem ekranda (ertele penceresi) hem testlerde kullanılır; saatler çalıştığı yerin yerel saatidir.
(() => {
  // Türkiye'nin tarihi değişmeyen resmî tatilleri (ay-gün). Dinî bayramlar Ayarlar ekranından eklenir.
  const SABIT = ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-29'];
  const iki = (n) => String(n).padStart(2, '0');
  const gunYaz = (d) => `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
  const isGunuMu = (d, p) => {
    const g = gunYaz(d);
    return p.isGunleri.includes(d.getDay()) && !p.tatiller.includes(g) && !(p.resmiTatil && SABIT.includes(g.slice(5)));
  };
  // d'den sonraki günlerde uygun(gün) olan ilk iş günü, dönüş saatinde. Bulunamazsa ertesi gün.
  function ilkIsGunu(d, p, uygun = () => true) {
    const [saat, dakika] = p.donusSaati.split(':').map(Number);
    const al = (n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, saat, dakika);
    for (let n = 1; n <= 60; n++) if (isGunuMu(al(n), p) && uygun(al(n))) return al(n);
    return al(1);
  }
  const ertesiIsGunu = (d, p) => ilkIsGunu(d, p);
  // Gelecek haftanın ilk iş günü (pazartesi tatilse sonraki iş günü).
  function gelecekHafta(d, p) {
    const pazartesi = new Date(d.getFullYear(), d.getMonth(), d.getDate() + ((8 - d.getDay()) % 7 || 7));
    return ilkIsGunu(d, p, (g) => g >= pazartesi);
  }
  const disa = { isGunuMu, ertesiIsGunu, gelecekHafta };
  if (typeof module === 'object') module.exports = disa;
  else window.IsGunu = disa;
})();

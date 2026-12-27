// Abonelik kullanım sınırları (5 saatlik, haftalık). İki kaynaktan beslenir:
// `claude -p /usage` çıktısı (model çağırmaz, kotadan harcamaz) ve çalışan turların rate_limit_event satırları.
const AYLAR = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

// Verilen anda saat diliminin UTC'den farkı (ms).
function dilimFarki(ms, dilim) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: dilim, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(ms).map((x) => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(ms / 60000) * 60000;
}
// "Dec 25, 10pm (Europe/Istanbul)" ya da yalnız "10:30pm (UTC)" -> zaman; okunamazsa null.
function sifirlanma(metin, simdi) {
  const m = /(?:([A-Z][a-z]{2}) (\d{1,2})(?:,| at) )?(\d{1,2})(?::(\d{2}))?(am|pm) \(([^)]+)\)/.exec(metin);
  if (!m) return null;
  try {
    const fark = dilimFarki(simdi, m[6]);
    const yerel = new Date(simdi + fark);
    const saat = (+m[3] % 12) + (m[5] === 'pm' ? 12 : 0);
    const ay = m[1] ? AYLAR.indexOf(m[1]) : yerel.getUTCMonth();
    if (ay < 0) return null;
    const kur = (yil, gun) => { const t = Date.UTC(yil, ay, gun, saat, +(m[4] || 0)); return t - dilimFarki(t - fark, m[6]); };
    let t = kur(yerel.getUTCFullYear(), m[2] ? +m[2] : yerel.getUTCDate());
    if (m[1] && t < simdi - 30 * 864e5) t = kur(yerel.getUTCFullYear() + 1, +m[2]); // yılbaşı
    if (!m[1] && t < simdi) t += 864e5;
    return t;
  } catch { return null; }
}
function metniCoz(metin, simdi = Date.now()) {
  const l = [];
  for (const s of String(metin || '').slice(0, 20000).split('\n')) {
    const m = /^Current (session|week)(?: \(([^)]{1,40})\))?: (\d{1,3})% used(.*)$/.exec(s.trim());
    if (!m || l.length >= 6) continue;
    const tur = m[1] === 'session' ? 'bes' : !m[2] || m[2] === 'all models' ? 'hafta' : 'hafta:' + m[2];
    l.push({ tur, yuzde: Math.min(100, +m[3]), sifir: sifirlanma(m[4], simdi) });
  }
  return l;
}

module.exports = function kotaKur(degisti) {
  const kayit = {}; // hesap -> { zaman, sinirlar: [{ tur, yuzde, sifir }] }
  const yaz = (hesap, sinirlar) => {
    if (!sinirlar.length) return false;
    const eski = kayit[hesap];
    kayit[hesap] = { zaman: Date.now(), sinirlar };
    if (!eski || JSON.stringify(eski.sinirlar) !== JSON.stringify(sinirlar) || Date.now() - eski.zaman > 60000) degisti();
    return true;
  };
  return {
    al: (hesap) => kayit[hesap],
    unut: (hesap) => { delete kayit[hesap]; },
    yasi: (hesap) => Date.now() - (kayit[hesap]?.zaman || 0),
    metinden: (hesap, metin) => yaz(hesap, metniCoz(metin)),
    // Tur sırasında gelen olayda yalnız iki ana sınır vardır; modele özel olanlar son sorgudaki gibi kalır.
    olaydan(hesap, bilgi) {
      const p = bilgi?.unifiedWindows;
      const yeni = [['bes', p?.five_hour], ['hafta', p?.seven_day]]
        .filter(([, w]) => Number.isFinite(w?.utilization))
        .map(([tur, w]) => ({ tur, yuzde: Math.max(0, Math.min(100, Math.round(w.utilization * 100))), sifir: Number.isFinite(w.resetsAt) ? w.resetsAt * 1000 : null }));
      if (!yeni.length) return;
      const kalan = (kayit[hesap]?.sinirlar || []).filter((s) => !yeni.some((y) => y.tur === s.tur));
      yaz(hesap, [...yeni, ...kalan]);
    },
  };
};
module.exports.metniCoz = metniCoz;

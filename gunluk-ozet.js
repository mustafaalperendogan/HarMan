// Günlüğün özeti: node gunluk-ozet.js [gün sayısı, varsayılan 7]
const fs = require('fs');
const os = require('os');
const path = require('path');
const KLASOR = path.join(process.env.PANEL_VERI || path.join(os.homedir(), '.harman'), 'gunluk');
const gunSayisi = +process.argv[2] || 7;
const sinir = Date.now() - gunSayisi * 864e5;
const l = (fs.existsSync(KLASOR) ? fs.readdirSync(KLASOR).filter((d) => d.endsWith('.jsonl')).sort() : [])
  .flatMap((d) => fs.readFileSync(path.join(KLASOR, d), 'utf8').split('\n'))
  .flatMap((s) => { try { return [JSON.parse(s)]; } catch { return []; } })
  .filter((o) => Date.parse(o.zaman) >= sinir);

const sec = (olay) => l.filter((o) => o.olay === olay);
const topla = (d, f) => d.reduce((t, o) => t + (f(o) || 0), 0);
const orta = (d) => { const s = [...d].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const sure = (ms) => (ms < 6e4 ? (ms / 1000).toFixed(1) + ' sn' : ms < 36e5 ? Math.round(ms / 6e4) + ' dk' : (ms / 36e5).toFixed(1) + ' sa');
const grupla = (d, f) => Object.entries(Object.groupBy(d, f)).sort((a, b) => b[1].length - a[1].length);
const baslik = (b) => console.log('\n## ' + b);

console.log(`Son ${gunSayisi} gün: ${l.length} olay${l.length ? `, ilk kayıt ${new Date(l[0].zaman).toLocaleString('tr-TR')}` : ''}`);
const turlar = sec('tur');
baslik(`Turlar (${turlar.length})`);
for (const [s, d] of grupla(turlar, (o) => o.sonuc)) console.log(`${s}: ${d.length}, ortanca süre ${sure(orta(d.map((o) => o.sure)))}`);
console.log(`Durum bildirmeden biten: ${turlar.filter((o) => o.sonuc === 'tamam' && !o.bildirdi).length}`);
baslik('İş başına');
for (const [, d] of grupla(turlar, (o) => o.is))
  console.log(`${d.at(-1).isim || '-'} · ${d.at(-1).ad}: ${d.length} tur, ${sure(topla(d, (o) => o.sure))}, ${topla(d, (o) => o.arac)} araç (${topla(d, (o) => o.aracHata)} hatalı), çıktı ${topla(d, (o) => o.token?.cikti)} token, sırada ${sure(topla(d, (o) => o.sirada))}`);
baslik('Durumlarda geçen süre (ortanca / toplam)');
for (const [s, d] of grupla(sec('durum').filter((o) => o.sure), (o) => o.eski)) console.log(`${s}: ${sure(orta(d.map((o) => o.sure)))} / ${sure(topla(d, (o) => o.sure))} (${d.length} kez)`);
baslik('Hata veren araçlar');
for (const [s, d] of grupla(sec('arac_hata'), (o) => o.arac).slice(0, 10)) console.log(`${s}: ${d.length}`);
baslik('Kullanıcı işlemleri');
for (const [s, d] of grupla(sec('istek').filter((o) => o.kod < 400 && o.uc.startsWith('POST')), (o) => `${o.uc}${o.kim === 'ork' ? ' (Kâhya)' : ''}`)) console.log(`${s}: ${d.length}`);
baslik('Hatalı ve yavaş istekler');
for (const [s, d] of grupla(sec('istek').filter((o) => o.kod >= 400), (o) => `${o.uc} ${o.kod}`)) console.log(`${s}: ${d.length}, son: ${d.at(-1).hata || ''}`);
for (const o of sec('istek').filter((o) => o.sure > 1000 && o.kod < 400).sort((a, b) => b.sure - a.sure).slice(0, 5)) console.log(`yavaş: ${o.uc} ${sure(o.sure)}`);
baslik('Tarayıcı');
for (const [s, d] of grupla(sec('tarayici'), (o) => `${o.cihaz} · ${o.tur}${o.mesaj ? ': ' + o.mesaj : ''}`).slice(0, 15)) console.log(`${s}: ${d.length}`);
baslik('Giriş, bildirim, sunucu');
for (const [s, d] of grupla(l.filter((o) => /^(giris|bildirim|panel)/.test(o.olay)), (o) => `${o.olay}${o.sonuc !== undefined ? ' ' + o.sonuc : ''}`)) console.log(`${s}: ${d.length}`);

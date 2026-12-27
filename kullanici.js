// Panele girebilenler: ~/.harman/kullanicilar.json. Şifrenin kendisi değil, scrypt özeti durur.
// Ekleme ya da şifre değiştirme: node kullanici.js <ad>    Silme: node kullanici.js <ad> --sil
const fs = require('fs');
const path = require('path');
const { randomBytes, scrypt, timingSafeEqual } = require('crypto');
const { VERI } = require('./ayar.js');

const DOSYA = path.join(VERI, 'kullanicilar.json');
const EN_KISA = 10;
const AD = /^[a-z0-9][a-z0-9._-]{0,39}$/;
const ozetle = (sifre, tuz) => new Promise((coz, red) => scrypt(sifre.normalize('NFC'), tuz, 64, { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, o) => (e ? red(e) : coz(o))));
const oku = () => { try { return JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return {}; throw e; } };
const bul = (ad) => { const l = oku(); return Object.hasOwn(l, ad) ? l[ad] : null; };
function yaz(l) {
  fs.mkdirSync(VERI, { recursive: true, mode: 0o700 });
  fs.writeFileSync(DOSYA + '.yeni', JSON.stringify(l, null, 1), { mode: 0o600 });
  fs.renameSync(DOSYA + '.yeni', DOSYA);
}

module.exports = {
  varMi: () => Object.keys(oku()).length > 0,
  // Şifre değişince değişir; eski girişler geçersiz olur.
  surum: (ad) => bul(ad)?.surum || null,
  async dogrula(ad, sifre) {
    const k = bul(ad);
    // Olmayan adda da aynı süre harcanır; hangi adların kayıtlı olduğu anlaşılmaz.
    const o = await ozetle(sifre, k ? Buffer.from(k.tuz, 'hex') : Buffer.alloc(16));
    return !!k && timingSafeEqual(o, Buffer.from(k.ozet, 'hex'));
  },
  async kaydet(ad, sifre) {
    if (!AD.test(ad)) throw new Error('Kullanıcı adı küçük harf, rakam, nokta, tire ve alt çizgiden oluşur.');
    if (sifre.length < EN_KISA) throw new Error(`Şifre en az ${EN_KISA} karakter olmalı.`);
    const tuz = randomBytes(16);
    yaz({ ...oku(), [ad]: { tuz: tuz.toString('hex'), ozet: (await ozetle(sifre, tuz)).toString('hex'), surum: randomBytes(8).toString('hex') } });
  },
  sil(ad) { const l = oku(); if (!Object.hasOwn(l, ad)) return false; delete l[ad]; yaz(l); return true; },
};

// Yazılan şifre ekranda görünmez.
function gizliSor(soru) {
  return new Promise((coz) => {
    process.stdout.write(soru);
    const g = process.stdin;
    let s = '';
    g.setRawMode(true);
    g.setEncoding('utf8');
    g.resume();
    const al = (p) => {
      for (const h of p) {
        if (h === '\u0003') { process.stdout.write('\n'); process.exit(1); }
        if (h === '\r' || h === '\n') { g.off('data', al); g.setRawMode(false); g.pause(); process.stdout.write('\n'); return coz(s); }
        if (h === '\u007f' || h === '\b') s = [...s].slice(0, -1).join('');
        else if (h >= ' ') s += h;
      }
    };
    g.on('data', al);
  });
}
if (require.main === module)
  (async () => {
    const ad = String(process.argv[2] || '').toLowerCase();
    if (!ad) throw new Error('Kullanım: node kullanici.js <kullanıcı adı> [--sil]');
    if (process.argv[3] === '--sil') return console.log(module.exports.sil(ad) ? `${ad} silindi.` : 'Böyle bir kullanıcı yok.');
    if (!process.stdin.isTTY) throw new Error('Şifre yalnız terminalden yazılır.');
    const sifre = await gizliSor(`${ad} için şifre (en az ${EN_KISA} karakter): `);
    if (sifre !== (await gizliSor('Yeniden yaz: '))) throw new Error('İki şifre aynı değil.');
    await module.exports.kaydet(ad, sifre);
    console.log(`${ad} kaydedildi. Bu kullanıcının önceki girişleri geçersiz oldu.`);
  })().catch((e) => { console.error(e.message); process.exitCode = 1; });

const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('kendi doğrulama: izin, hesap yoklama ve kapanan hesap', async (t) => {
  const veri = fs.mkdtempSync(path.join(os.tmpdir(), 'harman-giris-'));
  t.after(() => fs.rmSync(veri, { recursive: true, force: true }));
  const dosya = path.join(veri, 'dogrulama.js');
  fs.writeFileSync(dosya, `globalThis.D = { acik: true, sorulan: [], yoklama: 0 };
module.exports = () => ({
  surum: (ad) => (ad === 'ayse' ? 'dizin' : null),
  dogrula: async (ad, s) => { D.sorulan.push(ad); return s === 'dogru'; },
  acikMi: async () => { D.yoklama++; return D.acik; },
});`);
  const giris = require('../giris.js')({ veri, port: 1, gunluk() {}, dogrulama: dosya });
  const D = globalThis.D;
  await assert.rejects(giris.gir({ kullanici: 'baska', sifre: 'dogru' }), { kod: 401 });
  assert.deepEqual(D.sorulan, []); // izinli olmayan ad servise sorulmaz
  await assert.rejects(giris.gir({ kullanici: 'ayse', sifre: 'yanlis' }), { kod: 401 });
  const cerez = await giris.gir({ kullanici: 'Ayse', sifre: 'dogru', hatirla: true });
  const kim = giris.kim({ headers: { cookie: cerez.split(';')[0] } });
  assert.ok(kim);
  await giris.denetle(kim, true);
  assert.equal(D.yoklama, 0); // yeni doğrulanmış
  const gercek = Date.now;
  t.after(() => { Date.now = gercek; });
  Date.now = () => gercek() + 2 * 60e3;
  await giris.denetle(kim, true);
  assert.equal(D.yoklama, 1);
  D.acik = false;
  Date.now = () => gercek() + 13 * 3600e3;
  assert.ok(giris.bayatMi(kim));
  await assert.rejects(giris.denetle(kim), { kod: 401 });
  assert.equal(giris.gecerli(kim), false);
});

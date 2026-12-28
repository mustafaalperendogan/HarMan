const { test } = require('node:test');
const assert = require('node:assert');
const { ertesiIsGunu, gelecekHafta } = require('../public/isgunu.js');

const P = { donusSaati: '09:00', isGunleri: [1, 2, 3, 4, 5], resmiTatil: true, tatiller: [] };
const z = (m) => new Date(m); // yerel saat
const esit = (a, b) => assert.equal(a.getTime(), z(b).getTime());

test('ertesi iş günü hafta sonunu ve sabit tatili atlar', () => {
  esit(ertesiIsGunu(z('2026-12-28T10:00'), P), '2026-12-29T09:00');
  esit(ertesiIsGunu(z('2027-01-08T18:30'), P), '2027-01-11T09:00'); // cuma → pazartesi
  esit(ertesiIsGunu(z('2026-12-31T10:00'), P), '2027-01-04T09:00'); // 1 Ocak cuma
  esit(ertesiIsGunu(z('2026-12-31T10:00'), { ...P, resmiTatil: false }), '2027-01-01T09:00');
});
test('gece yarısından sonra da ertesi gün hesaplanır', () => esit(ertesiIsGunu(z('2026-12-29T00:30'), P), '2026-12-30T09:00'));
test('ek tatil, dönüş saati ve iş günleri ayarlanabilir', () => {
  esit(ertesiIsGunu(z('2026-12-28T10:00'), { ...P, tatiller: ['2026-12-29'], donusSaati: '08:30' }), '2026-12-30T08:30');
  esit(ertesiIsGunu(z('2027-01-08T10:00'), { ...P, isGunleri: [1, 2, 3, 4, 5, 6] }), '2027-01-09T09:00');
});
test('gelecek hafta pazartesiden başlar, tatilse kayar', () => {
  esit(gelecekHafta(z('2026-12-28T10:00'), P), '2027-01-04T09:00');
  esit(gelecekHafta(z('2027-01-03T10:00'), P), '2027-01-04T09:00'); // pazar
  esit(gelecekHafta(z('2026-12-28T10:00'), { ...P, tatiller: ['2027-01-04'] }), '2027-01-05T09:00');
});

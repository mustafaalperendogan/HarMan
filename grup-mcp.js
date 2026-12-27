// Gruptaki ajana verilen araçlar (stdio MCP sunucusu): arkadaşlarını görme, yazma, okuma, bekleme.
// Panelin kendi HTTP uçlarını kullanır; hangi iş olduğu PANEL_IS ile gelir.
const PANEL = process.env.PANEL_ADRES;
const IS = process.env.PANEL_IS;
const YOL = process.env.PANEL_YOL || '/api/grup'; // başka makinede: /api/uzak/grup
const fs = require('fs');
const path = require('path');
const EN_BUYUK = 50 * 1024 * 1024;
async function panel(yol, govde) {
  const baslik = { Authorization: 'Bearer ' + fs.readFileSync(process.env.PANEL_ANAHTAR, 'utf8').trim() };
  const ham = Buffer.isBuffer(govde);
  const y = await fetch(PANEL + YOL + yol, govde ? { method: 'POST', headers: { ...baslik, 'Content-Type': ham ? 'application/octet-stream' : 'application/json', Origin: PANEL }, body: ham ? govde : JSON.stringify(govde) } : { headers: baslik });
  const j = await y.json();
  if (!y.ok) throw new Error(j.hata);
  return j;
}
const metin = (description) => ({ type: 'string', description });
const araclar = {
  arkadaslar: {
    description: 'Gruptaki diğer ajanları parçaları, durumları, özetleri ve adımlarıyla listeler.',
    alanlar: {},
    yap: async () => JSON.stringify(await panel('/arkadaslar?is=' + IS), null, 1),
  },
  yaz: {
    description: 'Gruptaki bir ajana mesaj gönderir; mesaj onun sırasına girer ve onu uyandırır. Kısa ve tek başına anlaşılır yaz: sonuç, dosya yolu, sayı, soru. Kullanıcı bu mesajları görür.',
    alanlar: { isim: metin('Ajanın ismi, ör. Koala'), metin: metin('Mesaj') },
    yap: async (g) => { await panel('/ileti', { is: IS, isim: g.isim, metin: g.metin }); return 'İletildi'; },
  },
  oku: {
    description: 'Gruptaki bir ajanın son cevaplarını okur. Onu uyandırmaz.',
    alanlar: { isim: metin('Ajanın ismi') },
    yap: async (g) => (await panel(`/oku?is=${IS}&isim=${encodeURIComponent(g.isim)}`)).metin || '(henüz cevap yok)',
  },
  dosya_gonder: {
    description: 'Başka makinedeki grup arkadaşına bir dosya gönderir. Kullanıcı onaylayınca dosya arkadaşının makinesine iner ve ona haber verilir. Aynı makinedeki arkadaşına dosya gönderme, yolunu yaz.',
    alanlar: { isim: metin('Ajanın ismi'), yol: metin('Dosyanın bu makinedeki tam yolu (en çok 50 MB)'), not: metin('Dosyada ne var, ne işe yarayacak; tek kısa cümle. Kullanıcı onaylarken bunu görür.') },
    yap: async (g) => {
      const d = path.resolve(String(g.yol));
      const s = fs.statSync(d);
      if (!s.isFile()) throw new Error('Bu bir dosya değil: ' + d);
      if (s.size > EN_BUYUK) throw new Error('Dosya 50 MB sınırını aşıyor');
      await panel(`/dosya?is=${IS}&isim=${encodeURIComponent(g.isim)}&ad=${encodeURIComponent(path.basename(d))}&not=${encodeURIComponent(String(g.not).slice(0, 300))}`, fs.readFileSync(d));
      return 'Kullanıcının onayına sunuldu. Onaylarsa dosya arkadaşına kendiliğinden ulaşır, reddederse sana yazılır. Gönderme adımın tamam sayılır (bitti=true): onayı bekleme, kartında ayrıca isteme, tekrar gönderme. Başka işin kalmadıysa parçanı durum=bitti ile kapat.';
    },
  },
  bekle: {
    description: 'Arkadaşından gelecek bir şeyi beklediğini karta yazar. Çağırdıktan sonra turu bitir; mesaj gelince uyandırılırsın.',
    alanlar: { ne: metin('Kimden ne beklediğin, tek kısa cümle') },
    yap: async () => 'Tamam. Şimdi turu bitir.',
  },
};
const yaz = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
require('readline').createInterface({ input: process.stdin }).on('line', (satir) => {
  if (!satir.trim()) return;
  const { id, method, params } = JSON.parse(satir);
  if (id === undefined) return;
  if (method === 'initialize') yaz(id, { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'grup', version: '1.0.0' } });
  else if (method === 'ping') yaz(id, {});
  else if (method === 'tools/list')
    yaz(id, { tools: Object.entries(araclar).map(([name, a]) => ({ name, description: a.description, inputSchema: { type: 'object', properties: a.alanlar, required: Object.keys(a.alanlar) }, _meta: { 'anthropic/alwaysLoad': true } })) });
  else if (method === 'tools/call' && Object.hasOwn(araclar, params.name))
    araclar[params.name].yap(params.arguments || {}).then(
      (text) => yaz(id, { content: [{ type: 'text', text }] }),
      (e) => yaz(id, { isError: true, content: [{ type: 'text', text: 'Olmadı: ' + e.message }] })
    );
  else process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: 'yok: ' + method } }) + '\n');
});

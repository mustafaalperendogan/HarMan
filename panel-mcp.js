// Ajana "durum_bildir" aracını veren küçük MCP sunucusu (stdio).
// Araç çelişkili bildirimi geri çevirir, yoksa "tamam" döner; panel, çağrının içeriğini ajanın stream-json çıktısından okur.
const arac = {
  name: 'durum_bildir',
  description:
    'Kullanıcının ajan panelindeki kartı günceller. İşin başında adım listesiyle, her adım bitince ve turu bitirmeden hemen önce çağır. ' +
    'adimlar her çağrıda listenin TAMAMIDIR.',
  inputSchema: {
    type: 'object',
    required: ['adimlar', 'durum', 'ozet'],
    properties: {
      adimlar: {
        type: 'array',
        description: 'İşin tüm adımları, sırayla. Yeni adım çıkarsa listeye ekle.',
        items: {
          type: 'object',
          required: ['ad', 'bitti'],
          properties: { ad: { type: 'string' }, bitti: { type: 'boolean' } },
        },
      },
      durum: {
        type: 'string',
        enum: ['calisiyor', 'onay_bekliyor', 'sira_sende', 'takildi', 'bitti'],
        description: 'Kullanıcının bir soruyu cevaplaması ya da onay vermesi gerekiyorsa onay_bekliyor; onay değil, kullanıcının kendisinin bir iş yapması bekleniyorsa (ör. workflow çalıştırma, test, giriş) sira_sende; engel varsa takildi; işin tamamı bittiyse bitti.',
      },
      ozet: { type: 'string', description: 'Kartta görünen tek kısa cümle. onay_bekliyor ise sorunun kendisi, sira_sende ise kullanıcının yapacağı iş.' },
      secenekler: {
        type: 'array',
        maxItems: 3,
        items: { type: 'string' },
        description: 'onay_bekliyor/sira_sende/takildi için kısa cevap düğmeleri, ör. ["Onayla","Reddet"].',
      },
    },
  },
  _meta: { 'anthropic/alwaysLoad': true },
};

// Yalnız orkestratöre verilen araçlar; panelin kendi HTTP uçlarını kullanır.
const PANEL = process.env.PANEL_ADRES;
const metin = (description) => ({ type: 'string', description });
async function panel(yol, govde) {
  const yetki = { Authorization: 'Bearer ' + require('fs').readFileSync(process.env.PANEL_ANAHTAR, 'utf8') };
  const y = await fetch(PANEL + yol, !govde ? { headers: yetki } : { method: 'POST', headers: { ...yetki, 'Content-Type': 'application/json', Origin: PANEL }, body: JSON.stringify(govde) });
  const j = await y.json();
  if (!y.ok) throw new Error(j.hata);
  return j;
}
const orkestraAraclari = {
  ajan_ac: {
    description: 'Panelde yeni bir ajan kartı açar ve görevi başlatır. Ajan bu konuşmayı görmez; gorev tek başına anlaşılır olmalı.',
    alanlar: { ad: metin('Kartın kısa adı (en çok 80 karakter)'), gorev: metin('Ajana verilecek tam görev: ne yapacak, hangi kayıt/numara, kapsam, neyi yapmayacak, ne teslim edecek'), klasor: metin('Çalışma klasörü, ana klasöre göre yol. Boş bırakılırsa ana klasör.'), hesap: metin(`Ajanın çalışacağı hesabın kimliği. Yalnız kullanıcı isterse ver (ör. “Codex yapsın”); boşsa senin hesabın. Olabilecekler: ${process.env.PANEL_HESAPLAR || ''}`), model: metin('Claude Code: opus, sonnet, haiku ya da fable. Codex ve API: modelin tam kimliği. Yalnız kullanıcı isterse ver.'), caba: metin('low, medium, high, xhigh ya da max. Yalnız kullanıcı isterse ver.') },
    zorunlu: ['ad', 'gorev'],
    yap: async (g) => {
      const y = await panel('/api/yeni', { ad: g.ad, metin: g.gorev, klasor: g.klasor || '', model: g.model, caba: g.caba, hesap: g.hesap || process.env.PANEL_HESAP, kaynak: 'ajan' });
      return `Açıldı, ismi: ${y.isim}, id: ${y.id}`;
    },
  },
  ajanlari_listele: {
    description: 'Paneldeki ajan kartlarını isimleri, durumları, özetleri ve adımlarıyla listeler.',
    alanlar: {}, zorunlu: [],
    yap: async () => JSON.stringify(await panel('/api/isler'), null, 1),
  },
  ajan_oku: {
    description: 'Bir ajanın son konuşmasını (kullanıcı ve ajan metinleri) getirir. Sonuçları derlerken kullan.',
    alanlar: { id: metin('Ajan id') }, zorunlu: ['id'],
    yap: async (g) => (await panel('/api/is?id=' + encodeURIComponent(g.id))).mesajlar.filter((m) => !['arac', 'cikti'].includes(m.kim)).slice(-8).map((m) => `[${m.kim}] ${m.metin}`).join('\n\n').slice(-12000) || '(konuşma yok)',
  },
  ajana_yaz: {
    description: 'Var olan bir ajana mesaj gönderir. Yalnız kullanıcı o ajanı ya da işini kastettiyse kullan.',
    alanlar: { id: metin('Ajan id'), metin: metin('Gönderilecek mesaj') }, zorunlu: ['id', 'metin'],
    yap: async (g) => { await panel('/api/mesaj', { idler: [g.id], metin: g.metin, kimden: 'ork' }); return 'Gönderildi'; },
  },
};
// Hakeme durum_bildir yerine yalnız bu verilir; içeriğini panel ajanın çıktısından okur (hakem.js).
const hakemAraci = {
  name: 'hakem_karari',
  description: 'Denetimin sonucunu bildirir. Turun sonunda bir kez çağır. bulgular yalnız kanıtlanmış ve hâlâ geçerli hatalardır; yoksa boş liste ver.',
  inputSchema: {
    type: 'object', required: ['puan', 'bulgular', 'dogrulanamayan', 'ozet'],
    properties: {
      puan: { type: 'number', minimum: 0, maximum: 10, description: 'Ciddi hata varken en çok 6' },
      bulgular: { type: 'array', items: { type: 'object', required: ['onem', 'sorun', 'kanit', 'oneri'], properties: { onem: { type: 'string', enum: ['ciddi', 'orta', 'kucuk'] }, sorun: metin('Ne yanlış, nerede (dosya:satır, kayıt no)'), kanit: metin('Nasıl doğruladın: komut, çıktı, hesap'), oneri: metin('Nasıl düzelir, kısa') } } },
      dogrulanamayan: { type: 'array', items: metin('Erişemediğin ya da kanıt bulamadığın için kontrol edemediğin önemli nokta ve nedeni') },
      ozet: metin('Neleri nasıl kontrol ettin; 1-3 cümle'),
    },
  },
  _meta: arac._meta,
};
const soruAraci = {
  name: 'hakem_sor',
  description: 'Karar için gereken ve kendin ulaşamadığın veriyi denetlediğin ajandan ister. Çağırdıktan sonra turu bitir; cevap yeni mesaj olarak gelir. Karar verdiğin turda çağırma.',
  inputSchema: { type: 'object', required: ['sorular'], properties: { sorular: { type: 'array', minItems: 1, maxItems: 10, items: metin('Tek başına anlaşılır istek: hangi kayıt, hangi alan, hangi ham çıktı') } } },
  _meta: arac._meta,
};
const HAKEM = !!process.env.PANEL_HAKEM;
if (process.env.PANEL_HAKEM === 'grup') {
  const bulgu = hakemAraci.inputSchema.properties.bulgular.items;
  bulgu.properties.kime = metin('Bu hatayı düzeltecek ajanın ismi');
  bulgu.required.push('kime');
  soruAraci.inputSchema.properties.kime = metin('Sorulacak ajanın ismi; bir çağrıda tek ajan');
  soruAraci.inputSchema.required.push('kime');
}
function kararSorunu({ puan, bulgular }) {
  if (typeof puan !== 'number' || puan < 0 || puan > 10) return 'puan 0 ile 10 arasında bir sayı olmalı.';
  if (!Array.isArray(bulgular)) return 'bulgular bir liste olmalı; hata yoksa [] ver.';
  if (bulgular.some((b) => !b?.sorun || !b.kanit)) return 'Her bulguda sorun ve kanit dolu olmalı; kanıtın yoksa bulguyu çıkar.';
  if (puan > 6 && bulgular.some((b) => b.onem === 'ciddi')) return 'Ciddi bulgu varken puan en çok 6 olabilir. Puanı düşür ya da önemi yeniden değerlendir.';
}
const araclar = HAKEM ? [hakemAraci, soruAraci] : [arac, ...(PANEL ? Object.entries(orkestraAraclari).map(([name, a]) => ({ name, description: a.description, inputSchema: { type: 'object', properties: a.alanlar, required: a.zorunlu }, _meta: arac._meta })) : [])];

// Kartta durum ile yüzde çelişmesin: %100 yalnız iş bittiğinde görünür.
function celiski({ adimlar, durum }) {
  if (!Array.isArray(adimlar) || !adimlar.length) return 'adimlar boş olamaz; işin adımlarını listele.';
  const acik = adimlar.filter((a) => a.bitti !== true).map((a) => a.ad);
  if (durum === 'bitti' && acik.length) return `durum=bitti ama şu adımlar açık: ${acik.join('; ')}. Yaptıysan bitti=true yaz, gerek kalmadıysa listeden çıkar, kullanıcıyı bekliyorsan durum=onay_bekliyor ya da sira_sende bildir.`;
  if (durum !== 'bitti' && !acik.length) return `Bütün adımlar bitti ama durum=${durum}. İş tamamsa durum=bitti bildir; değilse kalan işi ya da beklediğin onayı bitti=false adım olarak ekle.`;
}

const yaz = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');

require('readline')
  .createInterface({ input: process.stdin })
  .on('line', (satir) => {
    if (!satir.trim()) return;
    const { id, method, params } = JSON.parse(satir);
    if (id === undefined) return; // bildirim
    if (method === 'initialize')
      yaz(id, {
        protocolVersion: params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: 'panel', version: '1.0.0' },
      });
    else if (method === 'tools/list') yaz(id, { tools: araclar });
    else if (method === 'tools/call') {
      const ork = PANEL && orkestraAraclari[params.name];
      if (ork) {
        ork.yap(params.arguments || {}).then(
          (text) => yaz(id, { content: [{ type: 'text', text }] }),
          (e) => yaz(id, { isError: true, content: [{ type: 'text', text: 'Olmadı: ' + e.message }] })
        );
        return;
      }
      if (HAKEM && params.name === 'hakem_sor') {
        const bos = !Array.isArray(params.arguments?.sorular) || !params.arguments.sorular.length;
        return yaz(id, { ...(bos && { isError: true }), content: [{ type: 'text', text: bos ? 'sorular boş olamaz.' : 'İletildi. Şimdi turu bitir; cevap sana gelecek.' }] });
      }
      const sorun = (HAKEM ? kararSorunu : celiski)(params.arguments || {});
      yaz(id, sorun ? { isError: true, content: [{ type: 'text', text: 'Kabul edilmedi, düzeltip yeniden çağır: ' + sorun }] } : { content: [{ type: 'text', text: 'tamam' }] });
    } else if (method === 'ping') yaz(id, {});
    else
      process.stdout.write(
        JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: 'yok: ' + method } }) + '\n'
      );
  });

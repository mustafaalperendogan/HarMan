const $ = (s, k = document) => k.querySelector(s);
const esc = (m) => String(m ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Ajanın yazdığı Markdown'ı biçimlendirir. Metin önce kaçışlanır, sonra yalnız buradaki etiketler eklenir.
function satirIci(m) {
  const kodlar = [];
  return esc(m.replace(/\u0000/g, ''))
    .replace(/(`+)(.+?)\1/g, (_, t, k) => `\0${kodlar.push(k.trim()) - 1}\0`)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/(?:(?!&quot;|&lt;|&gt;|&#39;)[^\s<)\0*])+)/g, (_, ad, u, ham) => `<a href="${u || ham}" target="_blank" rel="noopener noreferrer">${ad || ham}</a>`)
    .replace(/\*\*(?=\S)(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])/g, '$1<i>$2</i>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/\0(\d+)\0/g, (_, n) => `<code>${kodlar[n]}</code>`);
}
const LISTE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TABLO_CIZGISI = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const hucreler = (s) => s.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((h) => satirIci(h.trim().replace(/\\\|/g, '|')));
function bicimle(metin) {
  const s = metin.split('\n');
  const c = [];
  let n = 0;
  const tabloMu = (i) => s[i].includes('|') && s[i + 1]?.includes('|') && TABLO_CIZGISI.test(s[i + 1]);
  const ozel = (i) => /^\s*(```|>|#{1,6}\s)/.test(s[i]) || /^\s*([-*_])(\s*\1){2,}\s*$/.test(s[i]) || LISTE.test(s[i]) || tabloMu(i);
  function liste(girinti) {
    const sirali = /\d/.test(s[n].match(LISTE)[2]);
    const bas = sirali ? parseInt(s[n].match(LISTE)[2]) : 1;
    const l = [];
    while (n < s.length) {
      const e = s[n].match(LISTE);
      if (e && e[1].length >= girinti + 2 && l.length) l[l.length - 1] += liste(e[1].length);
      else if (e && e[1].length >= girinti && /\d/.test(e[2]) === sirali) { l.push(satirIci(e[3])); n++; }
      else if (!e && s[n].trim() && /^\s{2,}/.test(s[n]) && !ozel(n)) l[l.length - 1] += '<br>' + satirIci(s[n++].trim());
      else if (!s[n].trim() && s[n + 1]?.match(LISTE)?.[1].length >= girinti && (/\d/.test(s[n + 1].match(LISTE)[2]) === sirali || s[n + 1].match(LISTE)[1].length > girinti)) n++;
      else break;
    }
    const li = l.map((x) => `<li>${x}</li>`).join('');
    return sirali ? `<ol start="${bas}">${li}</ol>` : `<ul>${li}</ul>`;
  }
  while (n < s.length) {
    let e;
    if (!s[n].trim()) n++;
    else if (/^\s*```/.test(s[n])) {
      const k = [];
      for (n++; n < s.length && !/^\s*```\s*$/.test(s[n]); n++) k.push(s[n]);
      n++;
      c.push(`<pre><code>${esc(k.join('\n'))}</code></pre>`);
    } else if ((e = s[n].match(/^\s*(#{1,6})\s+(.*?)\s*#*$/))) { n++; c.push(e[1].length < 3 ? `<h4>${satirIci(e[2])}</h4>` : `<h5>${satirIci(e[2])}</h5>`); }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(s[n])) { n++; c.push('<hr>'); }
    else if (/^\s*>/.test(s[n])) {
      const k = [];
      while (n < s.length && /^\s*>/.test(s[n])) k.push(s[n++].replace(/^\s*> ?/, ''));
      c.push(`<blockquote class="md">${bicimle(k.join('\n'))}</blockquote>`);
    } else if (tabloMu(n)) {
      const bas = hucreler(s[n]);
      const l = [];
      for (n += 2; n < s.length && s[n].includes('|'); n++) l.push(hucreler(s[n]));
      c.push(`<div class="tablo"><table><tr>${bas.map((h) => `<th>${h}</th>`).join('')}</tr>${l.map((r) => `<tr>${r.map((h) => `<td>${h}</td>`).join('')}</tr>`).join('')}</table></div>`);
    } else if ((e = s[n].match(LISTE))) c.push(liste(e[1].length));
    else {
      const k = [satirIci(s[n++])];
      while (n < s.length && s[n].trim() && !ozel(n)) k.push(satirIci(s[n++]));
      c.push(`<p>${k.join('<br>')}</p>`);
    }
  }
  return c.join('');
}

const DURUM = {
  onay_bekliyor: ['!', 'Onay bekliyor', 'wait'],
  sira_sende: ['→', 'Sıra sende', 'turn'],
  takildi: ['×', 'Takıldı', 'stuck'],
  calisiyor: ['▶', 'Çalışıyor', 'work'],
  ajan_bekliyor: ['⋯', 'Arkadaşını bekliyor', 'queue'],
  sirada: ['≡', 'Sırada', 'queue'],
  bitti: ['✓', 'Bitti', 'done'],
  iptal: ['⊘', 'İptal', 'cancel'],
};
// İşin nasıl başlatıldığı: [etiket, simge]. Renk durum rozetine ayrıldığı için bunlar nötrdür.
const KAYNAK = {
  form: ['Yeni iş', '<path d="M8 3v10M3 8h10"/>'],
  komut: ['Komut', '<path d="m3 4 4 4-4 4M8.5 12H13"/>'],
  zamanlayici: ['Zamanlayıcı', '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.3"/>'],
  jira: ['Jira', '<path d="M2.5 4.5h11v2.2a1.4 1.4 0 0 0 0 2.6v2.2h-11V9.3a1.4 1.4 0 0 0 0-2.6zM9.5 4.5v7"/>'],
  mail: ['Mail', '<path d="M2.5 4h11v8h-11zM2.5 4.5 8 9l5.5-4.5"/>'],
  hakem: ['Hakem', '<path d="M8 2.500v11M4.500 13.500h7M3 4.500h10M3 4.500 1.500 9a1.800 1.800 0 0 0 3 0zM13 4.500 11.500 9a1.800 1.800 0 0 0 3 0z"/>'],
  ajan: ['Kâhya', '<path d="M3 6h10v7H3zM8 6V3M6 9v1M10 9v1"/>'],
};
const kaynakRozeti = (i) => {
  const [ad, simge] = KAYNAK[i.kaynak];
  return `<span class="kay" title="Başlatılma şekli: ${ad} · ${new Date(i.olusturma).toLocaleString('tr-TR')}"><svg viewBox="0 0 16 16" aria-hidden="true">${simge}</svg>${ad}</span>`;
};

const kalem = (i) => `<button class="kalem" data-ad="${i.id}" title="Adını değiştir" aria-label="${esc(i.ad)}: adını değiştir">✎</button>`;

const LOGO = {
  api: ['API', '#ececec', '#0b0b0b', 'M8.5 5.5 2 12l6.500 6.500 2-2L6 12l4.500-4.500zM15.500 5.500l-2 2L18 12l-4.500 4.500 2 2L22 12z'],
  claude: ['Claude', '#fbeee8', '#d97757', 'm4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z'],
  codex: ['Codex', '#ececec', '#0b0b0b', 'M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z'],
  openrouter: ['OpenRouter', '#ececec', '#0b0b0b', 'M16.778 1.844v1.919q-.569-.026-1.138-.032-.708-.008-1.415.037c-1.93.126-4.023.728-6.149 2.237-2.911 2.066-2.731 1.95-4.14 2.75-.396.223-1.342.574-2.185.798-.841.225-1.753.333-1.751.333v4.229s.768.108 1.61.333c.842.224 1.789.575 2.185.799 1.41.798 1.228.683 4.14 2.75 2.126 1.509 4.22 2.11 6.148 2.236.88.058 1.716.041 2.555.005v1.918l7.222-4.168-7.222-4.17v2.176c-.86.038-1.611.065-2.278.021-1.364-.09-2.417-.357-3.979-1.465-2.244-1.593-2.866-2.027-3.68-2.508.889-.518 1.449-.906 3.822-2.59 1.56-1.109 2.614-1.377 3.978-1.466.667-.044 1.418-.017 2.278.02v2.176L24 6.014Z'],
};

let veri = { isler: [], gruplar: [], hesaplar: [], webOturumlari: [], ayniAnda: 0 };
let secili = new Set();
let hedef = 'oto'; // oto: seçili işler, seçim yoksa orkestratör
const orkMu = (i) => i.tur === 'orkestrator';
const kartlar = () => veri.isler.filter((i) => !orkMu(i)); // orkestratörün kartı yoktur, alttaki şeritte görünür
const orkeMi = () => hedef === 'ork' || (hedef === 'oto' && !secili.size);
let bulunan = null; // arama sonucu (iş id'leri); arama yoksa null
let gecmisAcik = false;
let arsivAcik = false;
let webAcik = false; // her açılışta kapalı gelir, oturuma kaydedilmez
let webBulunan = null; // arama sonucu: web oturumu id -> konuşmada geçtiği yer
let suruklenen = null; // sürüklenen kartın elemanı
let acikIs = null; // konuşma ekranı açık olan iş
let acikSurum = -1;

// ---------- oturum ----------
// Ekranın kaldığı yer sunucuda tutulur; panel başka bilgisayarda açılınca aynı yerden sürer.
let taslak = {}; // yazılıp gönderilmemiş metinler
let sonOturum = null; // null: henüz yüklenmedi, kaydetme
let oturumSayaci;
const oturumMetni = () => JSON.stringify({ acikIs, secili: [...secili], ara: $('#ara').value, hedef, gecmisAcik, arsivAcik, taslak, ekler: ekTaslak() });
function oturumGonder() {
  clearTimeout(oturumSayaci);
  const m = oturumMetni();
  if (sonOturum === null || m === sonOturum) return;
  const onceki = sonOturum;
  sonOturum = m;
  return fetch('/api/oturum', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: m, keepalive: m.length < 60000 })
    .then((y) => { if (!y.ok) throw 0; })
    .catch(() => { if (sonOturum === m) sonOturum = onceki; }); // sonraki değişiklikte yeniden denenir
}
function oturumKaydet() {
  clearTimeout(oturumSayaci);
  oturumSayaci = setTimeout(oturumGonder, 400);
}
function taslakYaz(anahtar, metin) {
  if (metin) taslak[anahtar] = metin;
  else delete taslak[anahtar];
  oturumKaydet();
}
document.addEventListener('input', (o) => {
  const h = o.target;
  const anahtar = h.dataset.key || (h.id === 'dMetin' && 'd-' + acikIs) || (h.form?.id === 'toplu' && 'toplu');
  if (anahtar) taslakYaz(anahtar, h.value);
});
addEventListener('pagehide', oturumGonder);
$('#cikis').addEventListener('click', () => dene(async () => {
  await oturumGonder(); // yazılmakta olan metin kaybolmasın
  await api('/api/cikis', {});
  location.reload();
}));

// ---------- hareket (GSAP) ----------
// GSAP yüklenemezse ya da sistemde "hareketi azalt" açıksa panel aynı işi hareketsiz yapar.
const azHareket = matchMedia('(prefers-reduced-motion: reduce)');
const hareketVar = () => !!window.gsap && !azHareket.matches;
const TEMIZLE = 'transform,opacity,height,--perde';
function oyna(el, bas, son) {
  if (!hareketVar()) {
    window.gsap?.set(el, { clearProps: TEMIZLE });
    return son.onComplete?.();
  }
  gsap.fromTo(el, bas, { duration: 0.35, ease: 'power2.out', overwrite: true, clearProps: TEMIZLE, ...son });
}
const belir = (el, ek) => el.length && oyna(el, { opacity: 0, y: 14 }, { opacity: 1, y: 0, ...ek });

const kartYerleri = (kok) => new Map([...kok.querySelectorAll('article')].map((k) => {
  const r = k.getBoundingClientRect();
  return [k.dataset.ac, { x: r.left, y: r.top + scrollY, durum: k.dataset.durum }];
}));
// Kartları eski yerlerinden yenisine kaydırır. Eski yer ekranda görünen yerdir; yarıda kalan hareket oradan sürer.
function kartlariKaydir(kok, eski, haric) {
  const yeniler = [];
  for (const k of kok.querySelectorAll('article')) {
    const e = eski.get(k.dataset.ac);
    if (!e) { yeniler.push(k); continue; }
    if (k === haric) continue;
    const r = k.getBoundingClientRect();
    const x = e.x - r.left;
    const y = e.y - r.top - scrollY;
    if (Math.abs(x) > 1 || Math.abs(y) > 1) oyna(k, { x, y }, { x: 0, y: 0, duration: 0.45, ease: 'power3.out' });
    if (e.durum !== k.dataset.durum) oyna($('.b', k), { scale: 0.6 }, { scale: 1, duration: 0.6, ease: 'back.out(3)' });
  }
  belir(yeniler, { stagger: { amount: Math.min(0.3, yeniler.length * 0.04) } });
}

const cubukDegerleri = (kok) => new Map([...kok.querySelectorAll('[data-cubuk]')].map((c) => [c.dataset.cubuk, parseFloat(c.firstElementChild.style.width)]));
function cubuklariIlerlet(kok, eski, ilk) {
  if (!hareketVar()) return;
  for (const c of kok.querySelectorAll('[data-cubuk]')) {
    const son = +c.getAttribute('aria-valuenow');
    const bas = eski.get(c.dataset.cubuk) ?? (ilk ? 0 : son);
    if (bas === son) continue;
    const yazi = c.nextElementSibling;
    const d = { y: bas };
    const yaz = () => { c.firstElementChild.style.width = d.y + '%'; yazi.textContent = '%' + Math.round(d.y); };
    yaz();
    gsap.to(d, { y: son, duration: 0.8, ease: 'power2.out', onUpdate: yaz });
  }
}

// Pencere ve konuşma ekranında clearProps yok: GSAP temizlerken sabit konumlu elemanın içindeki listeyi başa sarıyor.
function pencereAc(p) {
  p.showModal();
  oyna(p, { opacity: 0, y: 24, scale: 0.97, '--perde': 0 }, { opacity: 1, y: 0, scale: 1, '--perde': 0.4, duration: 0.3, clearProps: '' });
}
function pencereKapat(p) {
  if (p.open) oyna(p, {}, { opacity: 0, y: 16, scale: 0.98, '--perde': 0, duration: 0.18, ease: 'power1.in', clearProps: '', onComplete: () => p.close() });
}
function detayGoster(ac) {
  const d = $('#detay');
  if (d.inert === !ac) return;
  d.inert = !ac;
  const bas = !hareketVar() ? 0 : d.hidden ? 100 : gsap.getProperty(d, 'xPercent');
  d.hidden = false;
  oyna(d, { xPercent: bas }, { xPercent: ac ? 0 : 100, duration: ac ? 0.4 : 0.25, ease: ac ? 'power3.out' : 'power2.in', clearProps: '', onComplete: () => (d.hidden = !ac) });
}

// ---------- yardımcılar ----------
async function api(yol, govde) {
  const y = await fetch(yol, govde && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(govde) });
  if (y.status === 401) location.reload(); // giriş süresi dolmuş: giriş ekranı gelir
  const j = await y.json();
  if (!y.ok) throw new Error(j.hata);
  return j;
}
let bildirimSayaci;
function bildir(metin) {
  const b = $('#bildirim');
  b.textContent = metin;
  b.hidden = false;
  oyna(b, { opacity: 0, y: 20 }, { opacity: 1, y: 0 });
  clearTimeout(bildirimSayaci);
  bildirimSayaci = setTimeout(() => oyna(b, {}, { opacity: 0, y: 20, duration: 0.2, onComplete: () => (b.hidden = true) }), 5000);
}
// ---------- onay ve soru pencereleri (SweetAlert2) ----------
// Kütüphane yüklenemezse tarayıcının kendi kutusu kullanılır; panel çalışmaya devam eder.
const pencereAyari = (ek) => ({
  target: [...document.querySelectorAll('dialog[open]')].at(-1) || document.body, heightAuto: false, scrollbarPadding: false, buttonsStyling: false, reverseButtons: true,
  showCancelButton: true, cancelButtonText: 'Vazgeç', customClass: { popup: 'sw', confirmButton: ek.tehlikeli ? 'sw-teh' : 'pri' },
});
// liste: [ad, açıklama] satırları
async function sor(baslik, { metin = '', liste = [], evet = 'Evet', tehlikeli = false } = {}) {
  if (!window.Swal) return confirm([baslik, metin, ...liste.map(([a, b]) => `• ${a}${b ? ` (${b})` : ''}`)].filter(Boolean).join('\n'));
  const html = (metin ? `<div>${esc(metin)}</div>` : '') + (liste.length ? `<ul class="sw-l">${liste.map(([a, b]) => `<li>${esc(a)}${b ? `<small>${esc(b)}</small>` : ''}</li>`).join('')}</ul>` : '');
  const y = await Swal.fire({ ...pencereAyari({ tehlikeli }), titleText: baslik, html, icon: tehlikeli ? 'warning' : 'question', confirmButtonText: evet, focusCancel: tehlikeli });
  return y.isConfirmed;
}
// Vazgeçilirse null döner.
async function sorMetin(baslik, deger, { evet = 'Kaydet', enCok = 80 } = {}) {
  if (!window.Swal) return prompt(baslik, deger)?.trim() || null;
  const y = await Swal.fire({
    ...pencereAyari({}), titleText: baslik, input: 'text', inputValue: deger, inputAttributes: { maxlength: enCok, autocomplete: 'off', 'aria-label': baslik }, confirmButtonText: evet,
    inputValidator: (v) => (v.trim() ? undefined : 'Boş bırakılamaz'), didOpen: () => Swal.getInput().select(),
  });
  return y.isConfirmed ? y.value.trim() : null;
}
const dene = (is) => is().catch((e) => { gunluk('uyari', e.message, e.stack); bildir(e.message); });

// Tarayıcıdaki hatalar panelin günlüğüne gider (gunluk.js). Aynı hata bir kez, sayfa başına en çok 20.
const yazilan = new Set();
function gunluk(tur, mesaj, yer, sure) {
  const k = tur + mesaj;
  if (sonOturum === null || yazilan.size >= 20 || (yazilan.has(k) && !sure)) return; // girişten önce yazılmaz
  yazilan.add(k);
  const cihaz = (matchMedia('(pointer:coarse)').matches ? 'telefon' : 'bilgisayar') + (matchMedia('(display-mode:standalone)').matches ? ' uygulama' : ' tarayıcı');
  fetch('/api/gunluk', { method: 'POST', body: JSON.stringify({ tur, mesaj: String(mesaj), yer: String(yer || ''), sure, cihaz, ekran: innerWidth + 'x' + innerHeight }) }).catch(() => {});
}
addEventListener('error', (o) => gunluk('hata', o.message, o.error?.stack || `${o.filename}:${o.lineno}`));
addEventListener('unhandledrejection', (o) => gunluk('hata', o.reason?.message || o.reason, o.reason?.stack));

const bugunMu = (z) => new Date(z).toDateString() === new Date().toDateString();
const bekliyorMu = (i) => ['onay_bekliyor', 'sira_sende', 'takildi'].includes(i.durum);
const ertelendiMi = (i) => !!i.ertele && !i.arsiv && bekliyorMu(i);
const kapaliMi = (i) => i.durum === 'bitti' || i.durum === 'iptal';
const taze = (i) => !i.arsiv && (!kapaliMi(i) || bugunMu(i.zaman));
// Hakem, denetlediği işin yanında durur ve onunla birlikte kalkar.
const hakemIsi = (i) => i.hakemlik && veri.isler.find((b) => b.id === i.hakemlik && b.hakem?.isId === i.id);
const hakemGrubuBul = (i) => i.hakemlik?.startsWith('grup:') && veri.gruplar.find((g) => 'grup:' + g.id === i.hakemlik && g.hakem?.isId === i.id); // grup hakeminin grubu
const guncelMi = (i) => (hakemIsi(i) && !i.arsiv ? guncelMi(hakemIsi(i)) : hakemGrubuBul(i) && !i.arsiv ? veri.isler.some((b) => b.grup === hakemGrubuBul(i).id && taze(b)) : taze(i)) || (!i.arsiv && !!i.grup && veri.isler.some((b) => b.grup === i.grup && taze(b))); // ana ekranda duran; grup dağılmadan birlikte durur
const suruyorMu = (i) => i.durum === 'calisiyor' || i.durum === 'sirada';
const ertelemeSimgesi = (i) => (!bekliyorMu(i) || i.arsiv ? '' : `<button class="kalem" data-ertele="${i.id}" title="Ertele" aria-label="${esc(i.ad)}: ertele">${simge('saat')}</button>`);
// Hakem bir kez atanır; atanmışsa düğme pasiftir, ayarı çerçeveden ya da hakemin panelinden değişir.
const hakemSimgesi = (i) => (i.hakemlik || i.uzak || i.arsiv ? '' : `<button class="kalem" data-hakem="${i.id}" ${i.hakem ? 'disabled title="Hakem atanmış"' : 'title="Hakem ata"'} aria-label="${esc(i.ad)}: hakem ata">${simge('hakem')}</button>`);
// Bekleyen kartta sessize alma, sessiz kartta geri açma düğmesi. Üstü çizili zil: kart sessiz.
const sessizAdi = (i) => (i.sessiz ? 'Bildirimi aç' : 'Sessize al');
const sessizSimgesi = (i) => (!i.sessiz && !bekliyorMu(i) ? '' : `<button class="kalem ses ${i.sessiz ? 'kapali' : ''}" data-sessiz="${i.id}" title="${i.sessiz ? 'Sessiz: bildirim gelmez. Açmak için bas' : 'Bildirimi durdur'}" aria-label="${esc(i.ad)}: ${sessizAdi(i)}">${simge(i.sessiz ? 'sessiz' : 'zil')}</button>`);
const arsivSimgesi = (i) => {
  if (!i.arsiv && suruyorMu(i)) return '';
  const ad = i.arsiv ? 'Arşivden çıkar' : 'Arşive ekle';
  return `<button class="kalem" data-arsiv="${i.id}" title="${ad}" aria-label="${esc(i.ad)}: ${ad}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3h11v3h-11zM3.5 6v7h9V6${i.arsiv ? 'M8 11.5v-4M6.3 9 8 7.3 9.7 9' : 'M6.5 8.5h3'}"/></svg></button>`;
};
const adim = (i) => [i.adimlar.filter((a) => a.bitti).length, i.adimlar.length];
const yuzde = ([b, t]) => (t ? Math.round((b / t) * 100) : 0);
const isYuzdesi = (i) => (i.durum === 'bitti' ? 100 : yuzde(adim(i)));
const saat = (z) => new Date(z).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
function once(z) {
  const dk = Math.floor((Date.now() - z) / 60000);
  return dk < 1 ? 'az önce' : dk < 60 ? `${dk} dk önce` : dk < 1440 ? `${Math.floor(dk / 60)} sa önce` : `${Math.floor(dk / 1440)} gün önce`;
}

const rozet = (d, n) => `<span class="b ${DURUM[d][2]}"><i>${DURUM[d][0]}</i>${n ? n + ' ' : ''}${DURUM[d][1]}</span>`;
const YILAN = '<svg class="yilan" viewBox="0 0 48 48" aria-hidden="true"><rect x="2" y="2" width="44" height="44" rx="13" pathLength="100"/></svg>';
const YILAN_TUR = 1800; // ms, index.html'deki süreyle aynı
const DALGA_TUR = 7000; // ms, index.html'deki süreyle aynı
const logo = (m, calisiyor) => {
  const [ad, zemin, renk, yol] = LOGO[m];
  return `<span class="lg" style="background:${zemin}"><svg viewBox="0 0 24 24" role="img" aria-label="${ad}"><path fill="${renk}" d="${yol}"/></svg>${calisiyor ? YILAN : ''}</span>`;
};
const cubuk = (y, anahtar) => `<div class="t" data-cubuk="${anahtar}" role="progressbar" aria-valuenow="${y}" aria-valuemin="0" aria-valuemax="100"><div style="width:${y}%"></div></div>`;

// Son turun bittiği an; çalışan kartta gerekmez.
function sonCalisma(i) {
  if (!i.sonCalisma || i.durum === 'calisiyor') return '';
  const d = new Date(i.sonCalisma);
  const tarih = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
  return `<small class="son-c" title="Son çalışma">${tarih} ${saat(d)} (${once(i.sonCalisma)})</small>`;
}
// Denetlenen işin kartında hakemin son durumu
function hakemDurumu(h) {
  const puan = h.puan === undefined ? '' : ` ${String(h.puan).replace('.', ',')}/10`;
  return { bekliyor: puan ? `Hakem${puan}` : 'Hakem hazır', denetliyor: `Hakem bakıyor · ${h.tur}. tur`, soruyor: 'Hakem bilgi istedi', duzeltiyor: `Hakem${puan} · düzeltiliyor`, gecti: `Hakem${puan} · ${h.acik ? 'eksik doğrulandı' : 'geçti'}`, sinir: `Hakem${puan} · ciddi hata kaldı`, hata: 'Hakem bakamadı' }[h.durum];
}
const altEtiket = (i) => `<div class="alt-e">${sonCalisma(i)}${i.hakem ? `<small class="hk-c ${['sinir', 'hata'].includes(i.hakem.durum) ? 'kotu' : ''}">${hakemDurumu(i.hakem)}</small>` : ''}</div>`;
const HAKEM_ETIKET = '<span class="hk-b">HAKEM</span>';
const GRUP_HAKEM_ETIKET = '<span class="hk-b">GRUP HAKEMİ</span>';
const hakemEtiketi = (i) => (!i.hakemlik ? '' : i.hakemlik.startsWith('grup:') ? GRUP_HAKEM_ETIKET : HAKEM_ETIKET);
const isRozeti = (i) => (i.hakem?.durum === 'denetliyor' ? `<span class="b queue"><i>⋯</i>Hakem bakıyor</span>` : rozet(i.durum));
function altSatir(i) {
  const [b, t] = adim(i);
  const p = [...(i.telefon?.url ? ['Telefonda açık'] : []), t ? `${b} / ${t} adım` : i.durum === 'bitti' ? 'Adım yok' : 'Plan henüz yok'];
  if (kapaliMi(i)) p.push(`${saat(i.zaman)} ${i.durum === 'bitti' ? 'bitti' : 'iptal edildi'}`);
  else if (bekliyorMu(i)) p.push(once(i.zaman));
  else if (i.planNotu) p.push(i.planNotu);
  if (i.bekleyen) p.push(`${i.bekleyen} mesaj sırada`);
  return p.map(esc).join(' · ');
}

const dugmeler = (i) =>
  i.secenekler.map((s, n) => `<button class="${n ? '' : 'pri'}" data-is="${i.id}" data-cevap="${esc(s)}">${esc(s)}</button>`).join('');

// Cevap bekleyen karta 5 dakikadır bakılmadıysa kart arada bir titrer. Bakmak: konuşmasını ya da yapılan işlerini açmak, cevap yazmaya başlamak.
const BAKMA_SINIRI = 5 * 60000;
const TITRE_TUR = [9000, 9000, 5000]; // ms, bekleme düzeyine göre; index.html'deki sürelerle aynı
// Ne zamandır bekliyor: 1 yarım saati, 2 bir saati aştı. Renk ve titreme buna göre belirginleşir.
const beklemeDuzeyi = (i) => { const dk = bekliyorMu(i) && !i.sessiz ? (Date.now() - i.zaman) / 60000 : 0; return dk > 60 ? 2 : dk > 30 ? 1 : 0; };
let bakilan = {}; // iş id -> son bakış; cihaza özel
try { bakilan = JSON.parse(localStorage.getItem('bakilan')) || {}; } catch {}
function bakildi(id) {
  if (!id) return;
  bakilan[id] = Date.now();
  document.querySelector(`article[data-ac="${CSS.escape(id)}"]`)?.classList.remove('titre');
  bakilan = Object.fromEntries(Object.entries(bakilan).filter(([k]) => k === id || veri.isler.some((i) => i.id === k)));
  try { localStorage.setItem('bakilan', JSON.stringify(bakilan)); } catch {}
}
const titresinMi = (i) => bekliyorMu(i) && !i.sessiz && !i.arsiv && i.id !== acikIs && Date.now() - Math.max(i.zaman, bakilan[i.id] || 0) > BAKMA_SINIRI;

// Simge ve altında ajanın ismi
const kimlik = (i) => `<div class="kim">${logo(i.model, i.durum === 'calisiyor')}${i.isim ? `<small title="${esc(i.karakter || '')}">${esc(i.isim)}</small>` : orkMu(i) ? '' : '<small>…</small>'}</div>`;
function kart(i) {
  const y = isYuzdesi(i);
  const sec = secili.has(i.id);
  return `<article class="c c-${DURUM[i.durum][2]} ${i.hakemlik ? 'hakem-k' : ''} ${hakemGrubuBul(i) && !bulunan && !i.arsiv ? 'hakem-g' : ''} ${bekliyorMu(i) ? 'att' : ''} ${i.sessiz ? 'sessiz' : ''} ${titresinMi(i) ? 'titre' : ''} ${['', 'bekle1', 'bekle2'][beklemeDuzeyi(i)]} ${sec ? 'sel' : ''}" data-ac="${i.id}" data-durum="${i.durum}" ${guncelMi(i) ? 'draggable="true"' : ''}>
    <div class="r">${kimlik(i)}<h3><button class="ad" data-ac="${i.id}">${esc(isAdi(i))}</button><span class="alt-ad"><em title="${esc(i.arac)}">${esc(i.hesapAd)}</em>${kalem(i)}${kapaliMi(i) ? '' : `<button class="kalem" data-iptal="${i.id}" title="Görevi iptal et" aria-label="${esc(i.ad)}: görevi iptal et">⊘</button>`}${sessizSimgesi(i)}${ertelemeSimgesi(i)}${hakemSimgesi(i)}${arsivSimgesi(i)}<button class="kalem sil" data-sil="${i.id}" title="Kartı sil" aria-label="${esc(i.ad)}: kartı sil"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4V2.8h3V4M4.5 4.5l.6 8.7h5.8l.6-8.7M6.8 7v4M9.2 7v4"/></svg></button>${hakemEtiketi(i)}${isRozeti(i)}</span></h3>
      <input type="checkbox" class="k" data-sec="${i.id}" ${sec ? 'checked' : ''} aria-label="${esc(i.ad)} işini seç"></div>
    <p class="m">${esc(i.durum === 'calisiyor' && i.sonArac ? i.sonArac : i.ozet)}</p>
    ${bekliyorMu(i) ? '' /* soru rahat okunsun; ilerleme konuşma panelinde görünür */ : `<div class="r p">${cubuk(y, i.id)}<b>%${y}</b></div><div class="r alt-sat">${kaynakRozeti(i)}<div class="s">${altSatir(i)}</div><button class="akb" data-akis="${i.id}">Yapılan işler</button></div>`}
    ${bekliyorMu(i) ? `<form class="r a" data-form="${i.id}">${dugmeler(i)}<div class="yaz ${acikAlan === 'k-' + i.id ? 'dinler' : ''} ${ekVar('k-' + i.id) ? 'ekli' : ''}"><textarea class="in" name="metin" rows="1" data-key="k-${i.id}" placeholder="${bosYazi('k-' + i.id)}" aria-label="Cevap yaz"></textarea><button type="button" class="atac" title="Dosya ekle" aria-label="Dosya ekle">${simge('atac')}</button><div class="ek-l" data-ekler="k-${i.id}"></div><button type="button" class="mik" data-mik="k-${i.id}" title="Konuşarak yaz" aria-label="Konuşarak yaz" aria-pressed="${dikte?.anahtar === 'k-' + i.id}">${simge('mik')}</button><button class="pri">Gönder</button></div><button type="button" class="akb ikon" data-akis="${i.id}" title="Yapılan işler" aria-label="${esc(i.ad)}: yapılan işler">${simge('liste')}</button></form>` : ''}
    ${altEtiket(i)}
  </article>`;
}

let dikte = null; // süren dikte (aşağıda)
let acikAlan = null; // dikteyle açılan kart alanının anahtarı; gönderilene ya da dışına dokunulana kadar açık durur
let ciziliyor = false; // odak kullanıcıdan değil, yeniden çizimden geliyor
// Yeniden çizerken yazılmakta olan metin ve imleç korunur.
function ciz(el, html) {
  if (el.dataset.html === html) return;
  const odak = el.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const imlec = odak ? document.activeElement.selectionStart : 0;
  const ilk = !el.childElementCount;
  const yerler = kartYerleri(el);
  const degerler = cubukDegerleri(el);
  const kaymalar = [...el.querySelectorAll('[data-kaydir]')].map((g) => [g.dataset.kaydir, g.scrollTop]);
  el.innerHTML = html;
  el.dataset.html = html;
  for (const [k, y] of kaymalar) { const g = $(`[data-kaydir="${k}"]`, el); if (g) g.scrollTop = y; }
  // Kart yeniden çizilince yılan başa sarmasın, kaldığı yerden dönsün.
  el.querySelectorAll('.yilan rect').forEach((y) => (y.style.animationDelay = `-${performance.now() % YILAN_TUR}ms`));
  // İkinci değer titremenin yeri: kartlar aynı anda değil, sırayla titresin.
  el.querySelectorAll('.att').forEach((k, n) => (k.style.animationDelay = `-${performance.now() % DALGA_TUR}ms, -${(performance.now() + n * 2300) % TITRE_TUR[k.classList.contains('bekle2') ? 2 : 0]}ms`));
  el.querySelectorAll('[data-key]').forEach((g) => {
    g.value = taslak[g.dataset.key] || '';
    if (g.dataset.key === odak) { ciziliyor = true; g.focus(); ciziliyor = false; g.setSelectionRange(imlec, imlec); }
  });
  kartlariKaydir(el, yerler);
  cubuklariIlerlet(el, degerler, ilk);
}

// Büyük/küçük harf ve Türkçe karakter farkı aranırken yok sayılır (sunucudakiyle aynı).
const sade = (m) => m.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
const kelimeler = () => sade($('#ara').value).split(/\s+/).filter(Boolean);
const kartYazisi = (i) => sade([i.ad, i.isim, i.arac, i.hesapAd, DURUM[i.durum][1], i.ozet, i.sonArac, '%' + isYuzdesi(i), KAYNAK[i.kaynak][0], altSatir(i), ...i.secenekler].join('\n'));
const webYazisi = (o) => sade([o.ad, o.hesapAd, webDurumu(o)].join('\n'));
const webDurumu = (o) => (o.durum === 'busy' ? 'çalışıyor' : o.durum === 'idle' ? 'boşta' : o.durum);
const gorunurMu = (i) => !bulunan || bulunan.has(i.id);
let aramaNo = 0;
async function aramaYap() {
  const q = $('#ara').value.trim();
  const no = ++aramaNo;
  const l = q ? await api('/api/ara?q=' + encodeURIComponent(q)) : null; // konuşma, adım, klasör
  if (no !== aramaNo) return; // daha yeni bir arama başladı
  const k = kelimeler();
  bulunan = l && new Set(kartlar().filter((i) => { const yazi = kartYazisi(i); return k.every((w, n) => yazi.includes(w) || l.isler[n]?.includes(i.id)); }).map((i) => i.id));
  webBulunan = l && new Map(veri.webOturumlari.filter((o) => { const yazi = webYazisi(o); return k.every((w, n) => yazi.includes(w) || l.web[n]?.includes(o.id)); }).map((o) => [o.id, l.parca[o.id]]));
  hepsiniCiz();
}

// ---------- seçili işlere toplu işlem ----------
const acikAdim = (i) => i.adimlar.filter((a) => !a.bitti).length;
const TOPLU = {
  bitir: { ad: 'Tamamla', soru: 'tamamlandı yapılsın mı', sonuc: 'tamamlandı', uygun: (i) => !kapaliMi(i) && !suruyorMu(i), not: (i) => (acikAdim(i) ? `, ${acikAdim(i)} adımı yapılmadı` : '') },
  arsiv: { ad: 'Arşivle', sonuc: 'arşivlendi', ek: { ac: true }, uygun: (i) => !i.arsiv && !suruyorMu(i) },
  cikar: { ad: 'Arşivden çıkar', sonuc: 'arşivden çıkarıldı', yol: 'arsiv', gizli: true, uygun: (i) => i.arsiv },
  ertele: { ad: 'Ertele', sonuc: 'ertelendi', uygun: (i) => bekliyorMu(i) && !i.arsiv && !i.ertele && !orkMu(i), hazirla: async (l) => { const zaman = await ertelemeSor(l); return zaman && { zaman }; } },
  sessiz: { ad: 'Sessize al', sonuc: 'sessize alındı', ek: { ac: true }, uygun: (i) => !i.sessiz && !i.arsiv && !kapaliMi(i) },
  sesac: { ad: 'Bildirimi aç', sonuc: 'yeniden bildirim gönderecek', yol: 'sessiz', gizli: true, uygun: (i) => i.sessiz },
  durdur: { ad: 'Durdur', soru: 'durdurulsun mu', sonuc: 'durduruldu', uygun: suruyorMu },
  iptal: { ad: 'İptal et', soru: 'iptal edilsin mi', sonuc: 'iptal edildi', uygun: (i) => !kapaliMi(i) },
  sil: { ad: 'Sil', soru: 'panelden silinsin mi', sonuc: 'silindi', uygun: () => true },
};
const topluIsler = (k) => veri.isler.filter((i) => secili.has(i.id) && TOPLU[k].uygun(i));
let topluSuruyor = false;
async function topluYap(k) {
  const l = topluIsler(k);
  const t = TOPLU[k];
  if (!l.length) return;
  if (t.soru && !(await sor(`${l.length} iş ${t.soru}?`, { liste: l.map((i) => [i.ad, DURUM[i.durum][1] + (t.not?.(i) || '')]), evet: t.ad, tehlikeli: k === 'sil' || k === 'iptal' }))) return; // arşiv geri alınabildiği için sormaz
  const ek = t.hazirla ? await t.hazirla(l) : t.ek;
  if (t.hazirla && !ek) return;
  topluSuruyor = true;
  hepsiniCiz();
  const s = await Promise.allSettled(l.map((i) => api('/api/' + (t.yol || k), { id: i.id, ...ek })));
  topluSuruyor = false;
  const kalan = l.filter((_, n) => s[n].status === 'rejected');
  if (k === 'sil') for (const i of l) if (!kalan.includes(i)) silineniUnut(i.id);
  secili = new Set(kalan.map((i) => i.id)); // olmayanlar seçili kalır
  hepsiniCiz();
  bildir(kalan.length ? `${l.length - kalan.length} iş ${t.sonuc}, ${kalan.length} iş olmadı: ${s.find((x) => x.status === 'rejected').reason.message}` : `${l.length} iş ${t.sonuc}.`);
}
function silineniUnut(id) {
  if (acikIs === id) isAc(null);
  taslakYaz('k-' + id, '');
  taslakYaz('d-' + id, '');
  for (const k of ['k-' + id, 'd-' + id]) if (ekli[k]) ekBosalt(k);
}

// ---------- erteleme ----------
const donusYaz = (t) => {
  const d = new Date(t);
  const gun = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
  const saat = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return (gun === 0 ? 'bugün' : gun === 1 ? 'yarın' : gun < 7 ? d.toLocaleDateString('tr-TR', { weekday: 'long' }) : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' })) + ' ' + saat;
};
const ertelenenSatir = (i) => `<article class="er c-${DURUM[i.durum][2]}" data-ac="${i.id}" title="${esc(i.isim)}: ${esc(i.ozet)}"><i class="b ${DURUM[i.durum][2]}" title="${DURUM[i.durum][1]}">${DURUM[i.durum][0]}</i><button class="ad" data-ac="${i.id}">${esc(i.ad)}</button><time>${donusYaz(i.ertele)}</time><button class="gun" data-erteleme-uzat="${i.id}" title="Dönüşü bir iş günü ileri al" aria-label="${esc(i.ad)}: bir iş günü daha ertele">+1 gün</button><button class="kalem" data-ertele="${i.id}" title="Zamanı değiştir" aria-label="${esc(i.ad)}: dönüş zamanını değiştir">${simge('saat')}</button><button class="kalem" data-erteleme-bitir="${i.id}" title="Şimdi geri al" aria-label="${esc(i.ad)}: ertelemeyi bitir">${simge('geri')}</button></article>`;
// Dönüş zamanını sorar; vazgeçilirse null döner.
async function ertelemeSor(l) {
  const simdi = new Date();
  const p = veri.parametre;
  const ertesi = IsGunu.ertesiIsGunu(simdi, p);
  const hafta = IsGunu.gelecekHafta(simdi, p);
  const secenek = [['Ertesi iş günü', ertesi], ['1 saat sonra', new Date(simdi.getTime() + 36e5)], ...(+hafta !== +ertesi ? [['Gelecek hafta', hafta]] : [])];
  if (!window.Swal) return (await sor('Ertelensin mi?', { metin: 'Dönüş: ' + donusYaz(ertesi) })) ? ertesi.getTime() : null;
  const eski = l.length === 1 && l[0].ertele; // zaten ertelenmiş: şimdiki zamanı seçili gelir
  const yerel = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const y = await Swal.fire({
    ...pencereAyari({}), titleText: eski ? `Yeni dönüş zamanı ne olsun? (şu an ${donusYaz(eski)})` : l.length > 1 ? `${l.length} iş ne zamana kadar beklesin?` : 'Ne zamana kadar beklesin?', confirmButtonText: eski ? 'Değiştir' : 'Ertele',
    html: `<div class="er-s">${secenek.map(([ad, d], n) => `<label><input type="radio" name="er" value="${d.getTime()}" ${n ? '' : 'checked'}><span>${ad}</span><small>${donusYaz(d)}</small></label>`).join('')}<label><input type="radio" name="er" value="sec"><span>Tarih ve saat seç</span><input type="datetime-local" class="in" min="${yerel(simdi)}" value="${yerel(eski ? new Date(eski) : ertesi)}" aria-label="Dönüş tarihi ve saati"></label></div>`,
    didOpen: (k) => { const t = k.querySelector('[type=datetime-local]'); t.addEventListener('input', () => (k.querySelector('[value=sec]').checked = true)); k.querySelector('[name=er]').focus(); },
    preConfirm: () => {
      const k = Swal.getPopup();
      const s = k.querySelector('[name=er]:checked').value;
      const t = s === 'sec' ? new Date(k.querySelector('[type=datetime-local]').value).getTime() : +s;
      if (t > Date.now()) return t;
      Swal.showValidationMessage('Gelecekte bir zaman seç');
      return false;
    },
  });
  return y.isConfirmed ? y.value : null;
}

// ---------- ayarlar ----------
let ekTatil = [];
const GUN_AD = [[1, 'Pzt'], [2, 'Sal'], [3, 'Çar'], [4, 'Per'], [5, 'Cum'], [6, 'Cmt'], [0, 'Paz']];
function tatilleriCiz() {
  $('#pTatil').innerHTML = ekTatil.sort().map((t) => `<li>${new Date(t + 'T12:00').toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'short' })}<button type="button" class="kalem" data-tatil-sil="${t}" aria-label="Tatili kaldır">✕</button></li>`).join('') || '<li class="yok">Eklenmiş gün yok.</li>';
}
let ayarSekmesi = 'sErteleme';
function sekmeSec(id) {
  ayarSekmesi = id;
  document.querySelectorAll('.sekmeler [role=tab]').forEach((s) => {
    const secili = s.id === id;
    s.setAttribute('aria-selected', secili);
    s.tabIndex = secili ? 0 : -1;
    $('#' + s.getAttribute('aria-controls')).hidden = !secili;
  });
  // API bağlantıları kendi penceresinde kaydedilir; o sekmede kaydedilecek bir şey yoktur.
  $('#pForm .pri').hidden = id !== 'sErteleme';
  $('#pIptal').textContent = id === 'sErteleme' ? 'Vazgeç' : 'Kapat';
}
$('.sekmeler').addEventListener('click', (o) => { if (o.target.role === 'tab') sekmeSec(o.target.id); });
$('.sekmeler').addEventListener('keydown', (o) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(o.key)) return;
  const l = [...document.querySelectorAll('.sekmeler [role=tab]')];
  const y = l[(l.indexOf(o.target) + (o.key === 'ArrowRight' ? 1 : l.length - 1)) % l.length];
  sekmeSec(y.id);
  y.focus();
});
function ayarAc() {
  const p = veri.parametre;
  const f = $('#pForm');
  f.donusSaati.value = p.donusSaati;
  f.resmiTatil.checked = p.resmiTatil;
  $('#pGun').innerHTML = GUN_AD.map(([n, ad]) => `<label><input type="checkbox" name="gun" value="${n}" ${p.isGunleri.includes(n) ? 'checked' : ''}><span>${ad}</span></label>`).join('');
  ekTatil = [...p.tatiller];
  tatilleriCiz();
  apiListeCiz();
  sekmeSec(ayarSekmesi);
  $('#pSurum').textContent = 'HarMan ' + veri.surum;
  pencereAc($('#ayarPen'));
}
$('#pForm').addEventListener('submit', (o) => {
  o.preventDefault();
  const f = o.target;
  dene(async () => {
    await api('/api/parametre', { donusSaati: f.donusSaati.value, resmiTatil: f.resmiTatil.checked, isGunleri: [...f.querySelectorAll('[name=gun]:checked')].map((e) => +e.value), tatiller: ekTatil });
    pencereKapat($('#ayarPen'));
    bildir('Ayarlar kaydedildi.');
  });
});

// ---------- API bağlantıları ----------
const OPENROUTER = 'https://openrouter.ai/api/v1';
let apiF = null; // açık form: { id, secili: [{ id, ad, baglam }] (ilki varsayılan), liste }
const apiBaglantilari = () => veri.hesaplar.filter((h) => h.api);
function apiListeCiz() {
  $('#apiListe').innerHTML = apiBaglantilari().map((h) => `<div class="ab">${logo(h.model)}<span><b>${esc(h.ad)}</b><small>${esc(h.api.secili[0].ad)}${h.api.secili.length > 1 ? ` ve ${h.api.secili.length - 1} model daha` : ''}${h.api.anahtar ? ' · anahtar ' + esc(h.api.anahtar) : ' · anahtarsız'}</small></span><button type="button" data-api-duzenle="${h.id}">Düzenle</button></div>`).join('');
}
function apiAc(id) {
  const h = veri.hesaplar.find((x) => x.id === id);
  const f = $('#apiForm');
  f.reset();
  apiF = { id, secili: h ? [...h.api.secili] : [], liste: null };
  $('#apiBaslik').textContent = h ? `“${h.ad}” bağlantısı` : 'API bağlantısı ekle';
  $('#apiTur').hidden = $('#apiTur').inert = !!h;
  $('#apiSil').hidden = !h;
  f.ad.value = h ? h.ad : 'OpenRouter';
  f.adres.value = h ? h.api.adres : OPENROUTER;
  $('#apiAdres').hidden = !h || h.model === 'openrouter';
  f.anahtar.placeholder = h?.api.anahtar ? `Kayıtlı: ${h.api.anahtar} (değiştirmek için yaz)` : '';
  apiDurum('');
  apiModelleriCiz();
  pencereAc($('#apiPen'));
}
const apiDurum = (m, hata) => { $('#apiDurum').textContent = m; $('#apiDurum').classList.toggle('hata', !!hata); };
const apiGovde = () => { const f = $('#apiForm'); return { id: apiF.id, ad: f.ad.value, adres: f.adres.value, anahtar: f.anahtar.value }; };
const fiyat = (m) => (m.girdi === undefined ? '' : !m.girdi && !m.cikti ? 'Ücretsiz' : `${m.girdi.toLocaleString('tr-TR')} / ${(m.cikti ?? 0).toLocaleString('tr-TR')} $`);
function apiModelleriCiz() {
  const { secili, liste } = apiF;
  $('#apiSecili').innerHTML = secili.map((m, n) => `<span class="${n ? '' : 'ana'}"><button type="button" data-api-ana="${n}" title="${n ? 'Varsayılan yap' : 'Varsayılan model'}">${esc(m.ad)}${n ? '' : ' <small>varsayılan</small>'}</button><button type="button" data-api-cikar="${n}" aria-label="${esc(m.ad)}: listeden çıkar">✕</button></span>`).join('');
  const ham = $('#apiAra').value.trim();
  const k = sade(ham).split(/\s+/).filter(Boolean);
  const uygun = (liste || []).filter((m) => k.every((x) => sade(m.ad + ' ' + m.id).includes(x)));
  const satir = (m) => `<label><input type="checkbox" class="k" value="${esc(m.id)}" ${secili.some((s) => s.id === m.id) ? 'checked' : ''}><span>${esc(m.ad)}${m.ad === m.id ? '' : `<small>${esc(m.id)}</small>`}</span><em>${fiyat(m)}</em></label>`;
  $('#apiModeller').innerHTML = (liste ? uygun.slice(0, 60).map(satir).join('') + (uygun.length > 60 ? `<p>${uygun.length - 60} model daha var, aramayı daralt.</p>` : '') : '') +
    (ham && !uygun.some((m) => m.id === ham) && !secili.some((m) => m.id === ham) ? `<p><button type="button" data-api-elle>“${esc(ham)}” kimliğini ekle</button></p>` : liste && !uygun.length ? '<p>Eşleşen model yok.</p>' : '');
}
async function apiIsi(dugme, yazi, is) {
  dugme.disabled = true;
  apiDurum(yazi);
  try { apiDurum(await is()); } catch (e) { apiDurum(e.message, true); }
  dugme.disabled = false;
}
$('#apiListe').addEventListener('click', (o) => { const id = o.target.closest('[data-api-duzenle]')?.dataset.apiDuzenle; if (id) apiAc(id); });
$('#apiEkle').addEventListener('click', () => apiAc());
$('#apiAra').addEventListener('input', apiModelleriCiz);
$('#apiAra').addEventListener('keydown', (o) => { if (o.key === 'Enter') o.preventDefault(); });
$('#apiTur').addEventListener('change', (o) => {
  const f = $('#apiForm');
  const acik = o.target.value === 'openrouter';
  $('#apiAdres').hidden = acik;
  f.adres.value = acik ? OPENROUTER : '';
  f.ad.value = acik ? 'OpenRouter' : '';
  $('#apiAra').value = '';
  Object.assign(apiF, { secili: [], liste: null });
  apiDurum('');
  apiModelleriCiz();
});
$('#apiModeller').addEventListener('change', (o) => {
  const m = apiF.liste.find((x) => x.id === o.target.value);
  apiF.secili = o.target.checked ? [...apiF.secili, { id: m.id, ad: m.ad, baglam: m.baglam }] : apiF.secili.filter((s) => s.id !== m.id);
  const y = $('#apiModeller').scrollTop;
  apiModelleriCiz();
  $('#apiModeller').scrollTop = y;
});
$('#apiPen').addEventListener('click', (o) => {
  const b = o.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.apiAna) { const [m] = apiF.secili.splice(+d.apiAna, 1); apiF.secili.unshift(m); apiModelleriCiz(); }
  if (d.apiCikar) { apiF.secili.splice(+d.apiCikar, 1); apiModelleriCiz(); }
  if ('apiElle' in d) { const id = $('#apiAra').value.trim(); apiF.secili.push({ id, ad: id }); $('#apiAra').value = ''; apiModelleriCiz(); }
  if (b.id === 'apiIptal') pencereKapat($('#apiPen'));
  const bu = apiF;
  if (b.id === 'apiGetir') apiIsi(b, 'Modeller alınıyor…', async () => {
    const { modeller } = await api('/api/baglanti/modeller', apiGovde());
    if (apiF !== bu) return '';
    bu.liste = modeller;
    apiModelleriCiz();
    return modeller.length ? `${modeller.length} model geldi. Fiyatlar bir milyon token için girdi / çıktı.` : 'Bu API model listesi vermedi; modelin kimliğini yazıp ekle.';
  });
  if (b.id === 'apiDene') apiIsi(b, 'Deneniyor…', async () => {
    if (!bu.secili.length) throw new Error('Önce bir model seç');
    await api('/api/baglanti/dene', { ...apiGovde(), model: bu.secili[0].id });
    return `Çalışıyor: ${bu.secili[0].ad} cevap verdi ve araç kullanabildi.`;
  });
  if (b.id === 'apiSil') dene(async () => {
    const n = veri.isler.filter((i) => i.hesap === bu.id).length;
    if (!(await sor('Bağlantı silinsin mi?', { metin: 'Kayıtlı anahtar da silinir.' + (n ? ` Bu bağlantıyla açılmış ${n} işin kartı kalır ama devam edemez.` : ''), evet: 'Sil', tehlikeli: true }))) return;
    await api('/api/baglanti/sil', { id: bu.id });
    pencereKapat($('#apiPen'));
    bildir('Bağlantı silindi.');
  });
});
$('#apiForm').addEventListener('submit', (o) => {
  o.preventDefault();
  apiIsi(o.target.querySelector('.pri'), 'Kaydediliyor…', async () => {
    await api('/api/baglanti', { ...apiGovde(), modeller: apiF.secili });
    pencereKapat($('#apiPen'));
    bildir('Bağlantı kaydedildi. Yeni işte seçebilirsin.');
    return '';
  });
});
$('#apiPen').addEventListener('close', () => { $('#apiForm').anahtar.value = ''; });

// ---------- çizim ----------
function hedefIsler() {
  if (hedef === 'oto') return veri.isler.filter((i) => secili.has(i.id));
  const l = kartlar().filter((i) => !i.arsiv && !i.hakemlik && !kapaliMi(i) && !ertelendiMi(i) && gorunurMu(i)); // toplu mesaj hakeme gitmez
  return hedef === 'calisan' ? l.filter((i) => i.durum === 'calisiyor') : l;
}

// ---------- açılır kapanır alanlar ----------
// Geçmiş, arşiv ve web oturumları: kendi içinde kayar, aşağı indikçe devamı çizilir.
const GRUP_ADIM = 12;
const gosterilen = {}; // alan -> çizilen kayıt sayısı
function grup(k, baslik, acik, aramada, l, yaz, not) {
  if (!l.length) return '';
  const ac = acik || aramada; // aramada bulunanlar hep açık
  if (!ac) delete gosterilen[k];
  const n = (gosterilen[k] ??= GRUP_ADIM);
  const ust = `<b>${baslik}</b><span>${l.length}${ac && not ? ' · ' + not : ''}</span>`;
  return `<section class="grup">${aramada ? `<div class="grup-b">${ust}</div>` : `<button class="grup-b" id="${k}" aria-expanded="${ac}"><i>›</i>${ust}</button>`}${ac ? `<div class="grup-i" data-kaydir="${k}" data-kalan="${Math.max(0, l.length - n)}">${yaz(l.slice(0, n))}</div>` : ''}</section>`;
}
function gruplariDoldur() {
  for (const g of document.querySelectorAll('.grup-i'))
    if (+g.dataset.kalan && g.clientHeight && g.scrollHeight - g.scrollTop - g.clientHeight < 300) {
      gosterilen[g.dataset.kaydir] += GRUP_ADIM;
      return hepsiniCiz();
    }
}
document.addEventListener('scroll', (o) => { if (o.target.matches?.('.grup-i')) gruplariDoldur(); }, { capture: true, passive: true });
addEventListener('resize', gruplariDoldur);

// ---------- grup (bölünen iş) ----------
const grupBul = (id) => id && veri.gruplar?.find((g) => g.id === id);
const cerceveVar = (id) => grupBul(id) || veri.isler.some((i) => i.hakem && 'h-' + i.id === id);
const grupUyeleri = (g) => kartlar().filter((i) => i.grup === g.id && !i.arsiv);
let kapaliGruplar = new Set(); // cihaza özel
try { kapaliGruplar = new Set(JSON.parse(localStorage.getItem('kapaliGruplar')) || []); } catch {}
const NOKTA = { wait: '#d9a520', turn: '#a688dd', stuck: '#d8655b', work: '#2a78d6', queue: '#a5a39b', done: '#3c9a3c', cancel: '#a5a39b' };
// Grup, ilk üyesinin sırasında durur. Aramada grup dağılır, yalnız bulunan kartlar görünür.
function kartVeGruplar(hepsi) {
  // Hakem kartı işinin hemen ardına gelir; iş bölünmüşse o çerçevede, değilse kendi çerçevesinde dururlar.
  const isiVar = (i) => !bulunan && hakemIsi(i) && hepsi.includes(hakemIsi(i));
  const l = hepsi.filter((i) => !isiVar(i)).flatMap((i) => [i, ...hepsi.filter((b) => isiVar(b) && hakemIsi(b) === i)]);
  const grubu = (i) => { if (hakemGrubuBul(i)) return hepsi.some((b) => b.grup === hakemGrubuBul(i).id) ? hakemGrubuBul(i) : null; const is = isiVar(i) ? hakemIsi(i) : i; return grupBul(is.grup) || (is.hakem && !is.arsiv ? hakemGrubu(is) : null); };
  const yazilan = new Set();
  return l.map((i) => {
    const g = !bulunan && grubu(i);
    if (!g) return kart(i);
    if (yazilan.has(g.id)) return '';
    yazilan.add(g.id);
    return grupHtml(g, l.filter((b) => grubu(b)?.id === g.id));
  }).join('');
}
// Bölünmemiş hakemli işin çerçevesi; sunucuda karşılığı yoktur.
const hakemGrubu = (is) => ({ id: 'h-' + is.id, ad: is.ad, hakemli: is, iletiler: [], iletiSayisi: 0 });
const isAdi = (i) => (hakemGrubuBul(i) && i.ad.startsWith('Grup hakemi: ') ? `“${hakemGrubuBul(i).ad}” grubunun hakemi` : hakemIsi(i) && i.ad.startsWith('Hakem: ') ? `“${hakemIsi(i).ad}” ${hakemIsi(i).grup ? 'parçasının' : 'işinin'} hakemi` : i.ad);
// Hakem atanmış ama kartı henüz açılmamış işte hakemin yeri
function bosHakem(i, hepsi) {
  if (!i.hakem || hepsi.some((b) => hakemIsi(b) === i)) return '';
  const h = hesapBul(i.hakem.hesap);
  return `<article class="c hakem-k hk-bos" data-hakem="${i.id}"><div class="r"><div class="kim">${logo(h?.model || 'api')}</div><h3>“${esc(i.ad)}” ${i.grup ? 'parçasının' : 'işinin'} hakemi<span class="alt-ad"><em>${esc(h ? aracHesap(h.arac, h.ad) : 'Hesabı kaldırılmış')}</em>${HAKEM_ETIKET}</span></h3></div><p class="m">Rençber bitirince denetleyecek.</p></article>`;
}
// Grup hakemi atanmış ama henüz çalışmamışsa çerçevedeki yeri
function bosGrupHakemi(g) {
  const h = hesapBul(g.hakem.hesap);
  return `<article class="c hakem-k hakem-g hk-bos" data-hakem-grup="${g.id}"><div class="r"><div class="kim">${logo(h?.model || 'api')}</div><h3>“${esc(g.ad)}” grubunun hakemi<span class="alt-ad"><em>${esc(h ? aracHesap(h.arac, h.ad) : 'Hesabı kaldırılmış')}</em>${GRUP_HAKEM_ETIKET}</span></h3></div><p class="m">Bütün parçalar bitince işin tamamını denetleyecek.</p></article>`;
}
function grupHtml(g, l) {
  const grupRef = l.find(hakemGrubuBul);
  const hepsi = [...l.filter((i) => i !== grupRef), ...(grupRef ? [grupRef] : [])];
  const gosterilen = (i) => !i.hakemlik || i === grupRef; // grup hakeminin sorusu da başlıkta görünür
  const u = hepsi.filter((i) => !i.hakemlik);
  const hakemler = u.filter((i) => i.hakem).length + (g.hakem ? 1 : 0);
  const sayi = `${u.length} rençber${hakemler ? ` + ${hakemler} hakem` : ''}`;
  const [b, t] = u.map(adim).reduce((a, [x, y]) => [a[0] + x, a[1] + y], [0, 0]);
  const y = u.every((i) => i.durum === 'bitti') ? 100 : Math.min(99, yuzde([b, t]));
  const enOnemli = Object.keys(DURUM).find((d) => hepsi.some((i) => gosterilen(i) && i.durum === d));
  const say = Object.keys(DURUM).map((d) => [d, hepsi.filter((i) => gosterilen(i) && i.durum === d).length]).filter(([d, n]) => n && bekliyorMu({ durum: d }));
  // Rençberlerin yazışmasıyla hakemlerin denetim akışı aynı listede, zaman sırasıyla durur.
  const denetlenen = u.filter((i) => i.hakem);
  const iletiler = [...g.iletiler, ...(g.hakem?.kayit || []).map((k) => ({ ...k, hakem: true })), ...denetlenen.flatMap((i) => i.hakem.kayit.map((k) => ({ ...k, kime: k.kimden.startsWith('Hakem') ? i.isim : 'Hakem', hakem: true })))].sort((a, b) => a.zaman - b.zaman);
  const son = iletiler.at(-1);
  const tur = g.hakemli ? 'Hakemli iş' : 'Rençberbaşı';
  const hepsiBitti = u.every((i) => kapaliMi(i));
  const grupHakemDugmesi = g.hakemli ? '' : `${g.hakem ? `<button data-denetim-grup="${g.id}" title="Grup hakemiyle rençberlerin yazışmasını aç">Grup denetimi</button>` : ''}${g.hakem && hepsiBitti && !['denetliyor', 'soruyor', 'duzeltiyor'].includes(g.hakem.durum) ? `<button data-denetle-grup="${g.id}">Şimdi denetle</button>` : ''}<button data-hakem-grup="${g.id}" title="Bütün parçalar bitince işin tamamını denetleyen rençber">${g.hakem ? 'Grup hakemi ayarı' : 'Grup hakemi ata'}</button>`;
  const grupHakemCipi = g.hakem ? `<span class="hk-c ${['sinir', 'hata'].includes(g.hakem.durum) ? 'kotu' : ''}">Grup: ${hakemDurumu(g.hakem)}</span>` : '';
  const yazismaDugmesi = denetlenen.map((i) => `<button data-denetim="${i.id}" title="Hakemle rençberin yazışmasını aç">Denetim yazışması${denetlenen.length > 1 ? ': ' + esc(i.ad) : ''}</button>`).join('');
  const istek = g.istekler || [];
  if (kapaliGruplar.has(g.id))
    return `<div class="c c-${DURUM[enOnemli][2]} ${say.length || istek.length ? 'att' : ''} grk" data-grup-ac="${g.id}" data-komsu="${u[0].id}">
      <div class="r"><div class="ikis">${u.slice(0, 3).map((i) => logo(i.model, i.durum === 'calisiyor')).join('')}</div><h3><button class="ad" data-grup-ac="${g.id}">${esc(g.ad)}</button><span class="alt-ad"><em>${tur} · ${sayi}</em>${rozet(enOnemli)}</span></h3></div>
      <ul class="uy">${hepsi.map((i) => `<li><i style="background:${NOKTA[DURUM[i.durum][2]]}"></i><b>${esc(i.isim)}</b>${hakemEtiketi(i)}<span>${esc(i.durum === 'calisiyor' && i.sonArac ? i.sonArac : i.ozet)}</span></li>`).join('')}${istek.length ? `<li><i style="background:${NOKTA.wait}"></i><b>${istek.length} dosya</b><span>gönderim onayını bekliyor</span></li>` : ''}${son ? `<li class="son"><span>${esc(son.kimden)} → ${esc(son.kime === 'grup' ? 'herkes' : son.kime)}: ${esc(son.metin)}</span></li>` : ''}</ul>
      <div class="r p">${cubuk(y, 'g-' + g.id)}<b>%${y}</b></div><div class="r alt-sat"><div class="s">${b} / ${t} adım</div><button class="akb" data-grup-ac="${g.id}">${g.hakemli ? 'Aç' : 'Rençberbaşını aç'}</button></div></div>`;
  return `<section class="takim ${g.hakemli ? 'hk-t' : ''}" data-komsu="${u[0].id}">
    <div class="tk-u"><button class="tk-kapat" data-grup-kapat="${g.id}" title="Daralt" aria-label="${esc(g.ad)}: daralt" aria-expanded="true">›</button><h3>${esc(g.ad)}</h3><span class="say" title="${b} / ${t} adım">${tur} · ${sayi}</span>${say.map(([d, n]) => rozet(d, n)).join('')}${istek.length ? `<span class="b wait"><i>!</i>${istek.length} dosya onayı</span>` : ''}${grupHakemCipi}<span class="tk-il">${cubuk(y, 'g-' + g.id)}<b>%${y}</b></span>${yazismaDugmesi}${grupHakemDugmesi}${g.hakemli ? `<button data-hakem="${g.hakemli.id}">Hakem ayarı</button>` : `<button data-grup-ekle="${g.id}">+ Rençber ekle</button><button data-grup-birlestir="${g.id}">Birleştir</button>`}</div>
    <div class="tk-i"><div class="tk-k">${hepsi.map((i) => kart(i) + bosHakem(i, hepsi)).join('')}${g.hakem && !grupRef ? bosGrupHakemi(g) : ''}</div>
      <div class="hab"><h4>${g.hakemli ? 'Denetim' : `Haberleşme <button class="bag" data-grup-hab="${g.id}" data-acik="${g.haberlesme ? '' : 1}">${g.haberlesme ? 'duraklat' : 'sürdür'}</button>`}</h4>
        <div class="hab-l" data-kaydir="hab-${g.id}" data-n="${g.iletiSayisi + '-' + (iletiler.at(-1)?.zaman || 0) + '-' + istek.map((x) => x.id).join()}">${[...iletiler.map((m) => [m.zaman, `<div class="il ${m.kimden === 'Sen' ? 'sen' : ''} ${m.hakem ? 'hk-il' : ''}" data-no="${m.zaman}"><b>${esc(m.kimden)}</b> → ${esc(m.kime === 'grup' ? 'herkes' : m.kime)}<time>${zamanYaz(m.zaman)}</time><p>${esc(m.metin)}</p></div>`]), ...istek.map((x) => [x.zaman, `<div class="il istek" data-no="${x.zaman}"><b>${esc(x.kimden)}</b> → ${esc(x.kime)}<time>${zamanYaz(x.zaman)}</time><p>Şu dosyayı <strong>${esc(x.nereye)}</strong> makinesine göndermek istiyor:</p><a href="/api/ek?id=${esc(x.ek)}" target="_blank" rel="noopener">${esc(x.ad)} · ${boyYaz(x.boy)}</a><p>${esc(x.not)}</p><div class="r"><button class="pri" data-dosya-yanit="${x.id}" data-grup="${g.id}" data-onay="1">Gönder</button><button data-dosya-yanit="${x.id}" data-grup="${g.id}">Reddet</button></div></div>`])].sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('') || `<p class="hab-bos">${g.hakemli ? 'Hakemin soruları ve kararları burada görünür.' : 'Rençberler birbirine yazınca burada görünür.'}</p>`}${g.hakemli || g.haberlesme ? '' : '<p class="hab-bos">Haberleşme duraklatıldı.</p>'}</div>
        ${g.hakemli ? '' : `<form class="hab-f" data-grup-form="${g.id}"><input class="in" name="metin" data-key="g-${g.id}" placeholder="Rençberbaşına yaz, hepsine gitsin…" aria-label="Bu rençberbaşındaki bütün rençberlere yaz" autocomplete="off"></form>`}</div>
    </div></section>`;
}
// Yeni ileti gelince liste sona kayar, ileti kısa süre renklenip eski rengine döner. Arada yukarı bakılıyorsa yer korunur.
const PARLAMA = 2600; // ms, index.html'deki süreyle aynı
const habSayisi = new Map(); // liste -> son görülen sayı
const ilkGorulme = new Map(); // ileti -> ekrana ilk geldiği an (yalnız yeni gelenler)
function haberlesmeyiKaydir() {
  const simdi = Date.now();
  for (const l of document.querySelectorAll('.hab-l')) {
    const k = l.dataset.kaydir;
    const onceki = habSayisi.get(k);
    const yeni = onceki !== l.dataset.n;
    habSayisi.set(k, l.dataset.n);
    for (const e of l.querySelectorAll('.il')) {
      const no = k + e.dataset.no;
      if (!ilkGorulme.has(no)) ilkGorulme.set(no, onceki === undefined ? 0 : simdi); // ilk açılışta eskiler parlamaz
      const gecen = simdi - ilkGorulme.get(no);
      if (gecen < PARLAMA) { e.classList.add('yeni'); e.style.animationDelay = -gecen + 'ms'; } // yeniden çizilince kaldığı yerden
    }
    if (yeni) l.scrollTo({ top: l.scrollHeight, behavior: onceki !== undefined && hareketVar() ? 'smooth' : 'instant' });
  }
}
function grupDurumu(id, kapali) {
  kapaliGruplar[kapali ? 'add' : 'delete'](id);
  kapaliGruplar = new Set([...kapaliGruplar].filter(cerceveVar));
  try { localStorage.setItem('kapaliGruplar', JSON.stringify([...kapaliGruplar])); } catch {}
  hepsiniCiz();
}

// ---------- bölme penceresi ----------
let bolme = null; // { tur: 'bol'|'ekle', id, is, parcalar, oneri }
const bolHesaplari = () => veri.hesaplar.filter((h) => h.giris);
function bolAc(tur, id) {
  const is = tur === 'bol' ? veri.isler.find((i) => i.id === id) : grupUyeleri(grupBul(id))[0];
  const bos = () => ({ ad: '', gorev: '', hesap: is.hesap, model: is.secModel || '', caba: is.secCaba || '' });
  bolme = { tur, id, is, parcalar: tur === 'bol' ? [bos(), bos()] : [bos()], bos };
  $('#bBaslik').textContent = tur === 'bol' ? `“${is.ad}” işini böl` : `“${grupBul(id).ad}” rençberbaşına rençber ekle`;
  $('#bHab').hidden = $('#bEkle').hidden = tur !== 'bol';
  $('#bForm').querySelector('.pri').textContent = tur === 'bol' ? 'Böl ve başlat' : 'Ekle ve başlat';
  parcalariCiz();
  pencereAc($('#bolPen'));
  if (tur !== 'bol') return;
  const bu = bolme;
  bu.oneri = 'Rençber parçaları hazırlıyor…';
  parcalariCiz();
  api('/api/bol/oner', { id }).then(({ parcalar }) => {
    if (bolme !== bu) return;
    parcalariOku();
    bu.oneri = '';
    // Kullanıcı bu arada yazmaya başladıysa yazdığı kalır.
    if (parcalar.length && bu.parcalar.every((p) => !p.ad && !p.gorev)) { bu.parcalar = parcalar.map((p) => ({ ...bos(), ...p })); bu.oneri = 'Rençberin önerisi; istediğin gibi değiştir.'; }
    parcalariCiz();
  }).catch((e) => { if (bolme === bu) { parcalariOku(); bu.oneri = e.message; parcalariCiz(); } });
}
function parcalariOku() {
  $('#bParcalar').querySelectorAll('.pr').forEach((e, n) => { for (const a of ['ad', 'gorev', 'hesap', 'model', 'caba']) bolme.parcalar[n][a] = e.querySelector(`[name=${a}]`).value; });
}
function parcalariCiz() {
  const { tur, is, parcalar, oneri } = bolme;
  $('#bOneri').textContent = oneri || '';
  $('#bOneri').classList.toggle('bekle', /…$/.test(oneri || ''));
  $('#bParcalar').innerHTML = parcalar.map((p, n) => `<div class="pr">${logo(hesapBul(p.hesap)?.model || is.model)}<input class="in" name="ad" maxlength="80" required placeholder="Parçanın adı, ör. DB işi" aria-label="Parçanın adı" value="${esc(p.ad)}">${parcalar.length > (tur === 'bol' ? 2 : 1) ? `<button type="button" class="kalem" data-parca-sil="${n}" aria-label="Parçayı kaldır">✕</button>` : '<span></span>'}
    <textarea name="gorev" rows="2" required placeholder="Ne yapsın, neye dokunmasın, sonucu kime iletsin?" aria-label="Görev">${esc(p.gorev)}</textarea>
    <div class="pr-s"><select name="hesap" aria-label="Hesap" ${tur === 'bol' && !n ? 'disabled' : ''}>${bolHesaplari().map((h) => `<option value="${h.id}" ${h.id === p.hesap ? 'selected' : ''} ${h.uzak && !h.grup ? 'disabled' : ''}>${esc(h.ad)}${h.uzak && !h.grup ? ' (orada güncelleme gerekiyor)' : ''}</option>`).join('')}</select><select name="model" aria-label="Model">${secenekler({ ...modelListesi(p.hesap), '': 'Model: varsayılan' }, p.model)}</select><select name="caba" aria-label="Çaba">${secenekler({ ...CABA_AD, '': 'Çaba: varsayılan' }, p.caba)}</select>${tur === 'bol' && !n ? `<small>${esc(is.isim)} bu parçayla sürer</small>` : ''}</div></div>`).join('');
  $('#bEkle').disabled = parcalar.length >= 6;
}
$('#bParcalar').addEventListener('change', (o) => {
  if (o.target.name !== 'hesap') return;
  parcalariOku();
  const p = bolme.parcalar[[...$('#bParcalar').children].indexOf(o.target.closest('.pr'))];
  if (!(p.model in modelListesi(p.hesap))) p.model = ''; // her aracın modelleri ayrı
  parcalariCiz();
});
$('#bolPen').addEventListener('close', () => (bolme = null));

// ---------- denetim yazışması ----------
let denetimIs = null; // { id } ya da { grup }
let denetimSurum = '';
function denetimAc(hedef) {
  bakildi(hedef.id);
  denetimIs = hedef;
  denetimSurum = '';
  $('#dnListe').innerHTML = '';
  pencereAc($('#denetimPen'));
  dene(denetimCiz);
}
// Açıkken her değişiklikte yenilenir; en altta duruluyorsa yeni mesaja kayar.
async function denetimCiz() {
  const hedef = denetimIs;
  const g = hedef.grup && grupBul(hedef.grup);
  const is = !g && veri.isler.find((i) => i.id === hedef.id);
  const h = (g || is)?.hakem;
  if (!h) return pencereKapat($('#denetimPen'));
  const ref = veri.isler.find((i) => i.id === h.isId);
  const uyeler = g ? grupUyeleri(g) : [is];
  const ozet = g ? `“${g.ad}” grubu (${uyeler.map((i) => i.isim).join(', ')})` : `${is.isim || 'Rençber'} (${is.ad})`;
  ciz($('#dnUst'), `<div class="r"><h3>Denetim yazışması<small>${esc(ozet)} ve ${ref ? 'hakemi ' + esc(ref.isim) : 'hakemi'} · ${esc(hakemDurumu(h))}</small></h3><button id="dnKapat" aria-label="Kapat">✕</button></div>`);
  const calisan = [ref, ...uyeler].find((i) => i?.durum === 'calisiyor');
  ciz($('#dnSimdi'), calisan ? `<span class="nokta"></span>${esc(calisan === ref ? 'Hakem' : calisan.isim)}: ${esc(calisan.sonArac || calisan.ozet)}` : esc(g ? ref?.ozet || 'Bütün parçalar bitince denetleyecek.' : is.ozet));
  const surum = [...uyeler, ref].map((i) => i && i.id + i.surum).join();
  if (surum === denetimSurum) return;
  denetimSurum = surum;
  const { yazisma } = await api('/api/hakem/yazisma?' + (g ? 'grup=' + g.id : 'id=' + is.id));
  if (denetimIs !== hedef || denetimSurum !== surum) return;
  const k = $('#dnListe');
  const altta = k.scrollHeight - k.scrollTop - k.clientHeight < 60;
  k.innerHTML = yazisma.map((m) => m.taraf === 'olay' ? `<div class="msg d-olay">${esc(m.metin)} · ${zamanYaz(m.zaman)}</div>`
    : `<div class="msg d-${m.taraf} ${m.taraf === 'sen' ? 'sen' : ''}"><small><b>${m.taraf === 'sen' ? 'Sen → hakem' : esc(m.kimden) + (m.not ? ' (notu)' : m.taraf === 'hakem' ? ' → ' + esc(m.kime || is.isim) : ' → hakem')}</b> · ${zamanYaz(m.zaman)}</small>${m.taraf === 'rencber' || m.not ? `<div class="md">${bicimle(m.metin)}</div>` : esc(m.metin)}</div>`).join('') || '<p class="hab-bos">Henüz yazışma yok. Rençber bitirince hakem bakacak.</p>';
  if (altta) k.scrollTop = k.scrollHeight;
}
$('#denetimPen').addEventListener('close', () => (denetimIs = null));

// ---------- hakem penceresi ----------
let hakemIs = null; // açık pencerenin hedefi: { istek: { id } ya da { grup }, ad, hakem, model, hesap, bitti }
function hakemModelleri(model = '') {
  const id = $('#hHesap').value;
  const h = hesapBul(id);
  $('#hModel').innerHTML = secenekler(modelListesi(id), model);
  $('#hUyari').textContent = h?.model === hakemIs.model && id === hakemIs.hesap ? 'Bu, işi yapan rençberle aynı hesap. Farklı bir araç ya da en azından farklı bir model seçersen aynı hatayı gözden kaçırma ihtimali azalır.'
    : h?.api && ($('#hModel').value || h.api.secili[0].id) === 'openrouter/free' ? 'Bu seçenekte OpenRouter her istekte farklı bir model kullanabilir. Konuşmanın tamamı her seferinde gönderildiği için geçmiş kaybolmaz, ama kararlar tutarsız olabilir. Hakem için belirli bir model seçmek daha iyidir.'
    : h?.api ? 'İşin isteği, sonucu ve okuduğu dosyalar bu API’ye gider. Dosyaları değiştirmemesi talimatla sağlanır. Küçük ve ücretsiz modeller hataları kaçırabilir ya da olmayan hata bulabilir.'
    : 'İşin isteği, sonucu ve okuduğu dosyalar bu hesaba gider.' + (h?.model === 'codex' ? ' Codex hakem salt okunur çalışır, dosya değiştiremez.' : ' Dosyaları değiştirmemesi büyük ölçüde talimatla sağlanır.');
}
function hakemAc(id, grupId) {
  const g = grupId && grupBul(grupId);
  const is = g ? grupUyeleri(g)[0] : veri.isler.find((i) => i.id === id);
  hakemIs = g ? { istek: { grup: g.id }, ad: g.ad, hakem: g.hakem, model: is.model, hesap: is.hesap, bitti: grupUyeleri(g).every((i) => i.durum === 'bitti') }
    : { istek: { id }, ad: is.ad, hakem: is.hakem, model: is.model, hesap: is.hesap, bitti: is.durum === 'bitti' };
  const h = hakemIs.hakem;
  const l = veri.hesaplar.filter((x) => x.giris && !x.uzak);
  // Önce başka araç: Claude'un işine Codex, diğerlerine Claude; yoksa başka hesap.
  const onerilen = l.find((x) => x.model !== hakemIs.model && ['codex', 'claude'].includes(x.model)) || l.find((x) => x.model !== hakemIs.model) || l.find((x) => x.id !== hakemIs.hesap) || l[0];
  $('#hBaslik').textContent = `“${hakemIs.ad}” ${g ? (h ? 'grubunun hakemi' : 'grubuna hakem ata') : h ? 'işinin hakemi' : 'işine hakem ata'}`;
  $('#hAciklama').textContent = g ? 'Grup hakemi, bütün parçalar bitince işin tamamına bakar: parçalar birlikte isteğini karşılıyor mu, aralarında çelişki ya da boşluk var mı? Her ciddi hatayı sorumlu rençbere gönderir, hepsi düzeltince yeniden bakar.' : 'Hakem ayrı bir rençberdir. İşi yapmaz; rençber “bitti” deyince sonucu kendisi kontrol eder, puanlar ve ciddi hataları düzeltmesi için rençbere gönderir. Farklı araç ya da model seçmek hataları daha iyi yakalar.';
  $('#hHesap').innerHTML = secenekler(Object.fromEntries(l.map((x) => [x.id, aracHesap(x.arac, x.ad)])), h?.hesap || onerilen?.id);
  $('#hHesap').disabled = !!h; // hakem değiştirmek için önce kaldırılır
  $('#hHesap').title = h ? 'Başka hakem için önce bu hakemi kaldır' : '';
  $('#hCaba').innerHTML = secenekler(CABA_AD, h?.caba);
  $('#hTur').innerHTML = [1, 2, 3, 4, 5].map((n) => `<option ${n === (h?.enCok || 3) ? 'selected' : ''}>${n}</option>`).join('');
  $('#hForm').not.value = h?.not || '';
  $('#hKaldir').hidden = !h;
  $('#hForm').querySelector('.pri').textContent = hakemIs.bitti ? 'Kaydet ve denetle' : h ? 'Kaydet' : 'Hakem ata';
  hakemModelleri(h?.model);
  pencereAc($('#hakemPen'));
}
$('#hHesap').addEventListener('change', () => hakemModelleri());
$('#hModel').addEventListener('change', () => hakemModelleri($('#hModel').value));
$('#hIptal').addEventListener('click', () => pencereKapat($('#hakemPen')));
$('#hKaldir').addEventListener('click', () => dene(async () => {
  await api('/api/hakem/kaldir', hakemIs.istek);
  pencereKapat($('#hakemPen'));
  bildir('Hakem kaldırıldı, kartı arşive gitti.');
}));
$('#hForm').addEventListener('submit', (o) => {
  o.preventDefault();
  const f = o.target;
  dene(async () => {
    await api('/api/hakem', { ...hakemIs.istek, hesap: f.hesap.value, model: f.model.value, caba: f.caba.value, enCok: +f.enCok.value, not: f.not.value });
    pencereKapat($('#hakemPen'));
    bildir(hakemIs.bitti ? 'Hakem işi denetliyor.' : hakemIs.istek.grup ? 'Grup hakemi atandı. Bütün parçalar bitince denetleyecek.' : 'Hakem atandı. Rençber bitirince denetleyecek.');
  });
});

// ---------- alanlar arası geçiş ----------
// Kart ana ekran, geçmiş ve arşiv arasında yer değiştirince eski yerinden yenisine uçar; kapalı alana girerken başlığına küçülür,
// oradan çıkarken başlıktan büyür. Silinen kart yerinde söner. Uçan, kartın kopyasıdır; asıl kart bu sırada gizli durur.
const yerAdi = (i) => (i.arsiv ? 'arsiv' : ertelendiMi(i) ? 'ertelenen' : guncelMi(i) ? 'ana' : 'gecmis');
let sonYerler = new Map(); // iş id -> son çizimdeki yeri
let sonBulunan = null;
const kartBul = (id) => $(`#isler article[data-ac="${CSS.escape(id)}"], #ertelenen article[data-ac="${CSS.escape(id)}"], #alt article[data-ac="${CSS.escape(id)}"]`);
const alanBasligi = (yer) => (yer === 'arsiv' || yer === 'gecmis' ? $('#' + yer) : null);
function gecisHazirla() {
  const yeni = new Map(kartlar().map((i) => [i.id, yerAdi(i)]));
  const aramaAyni = sonBulunan === bulunan;
  const eski = sonYerler;
  sonYerler = yeni;
  sonBulunan = bulunan;
  if (!aramaAyni || !hareketVar() || document.hidden) return [];
  return [...eski]
    .filter(([id, yer]) => yeni.get(id) !== yer)
    .slice(0, 12)
    .map(([id, yer]) => {
      const e = kartBul(id);
      const kaynak = e || alanBasligi(yer);
      return { id, nereye: yeni.get(id), kopya: e?.cloneNode(true), kartti: !!e, bas: kaynak?.getBoundingClientRect() };
    });
}
function gecisOynat(l) {
  const sahne = $('#ucan');
  l.forEach(({ id, nereye, kopya, kartti, bas }, n) => {
    const kart = nereye && kartBul(id);
    const baslik = alanBasligi(nereye);
    if (kart) { gsap.killTweensOf(kart); gsap.set(kart, { clearProps: 'transform,opacity' }); } // belirme hareketi varış yerini kaydırmasın
    const hedef = (kart || baslik)?.getBoundingClientRect();
    const u = kopya || kart?.cloneNode(true);
    if (!u || (!bas && !hedef)) return;
    if (kart) u.className = kart.className; // yeni durumunun rengiyle gitsin
    u.classList.remove('titre', 'sel');
    for (const e of [u, ...u.querySelectorAll('*')]) for (const o of ['data-ac', 'data-key', 'data-ekler', 'data-cubuk', 'data-sec', 'data-form']) e.removeAttribute(o);
    u.inert = true;
    const b = bas || hedef;
    const kucuk = (r) => ({ left: r.left + 20, top: r.top + 4, width: Math.min(150, r.width), height: Math.max(20, r.height - 8), opacity: 0 });
    const yerinde = (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height, opacity: 1 });
    const ilk = kartti ? yerinde(b) : kucuk(b);
    const son = kart ? yerinde(hedef) : baslik ? kucuk(hedef) : { ...yerinde(b), opacity: 0, scale: 0.92 }; // silindi
    Object.assign(u.style, { position: 'fixed', margin: 0, overflow: 'hidden', minHeight: 0 });
    sahne.append(u);
    if (kart) kart.style.visibility = 'hidden';
    gsap.fromTo(u, { scale: 1, ...ilk }, {
      scale: 1, ...son, duration: nereye ? 0.55 : 0.28, delay: n * 0.05, ease: nereye ? 'power3.inOut' : 'power2.in',
      onComplete: () => {
        u.remove();
        const k = kartBul(id);
        if (k) k.style.visibility = '';
        const g = nereye && alanBasligi(nereye);
        if (g) oyna(g, { backgroundColor: getComputedStyle(document.documentElement).getPropertyValue('--z-ffe9ab') }, { backgroundColor: 'rgba(255,233,171,0)', duration: 0.9, clearProps: 'backgroundColor' });
      },
    });
  });
}

function hepsiniCiz() {
  if (suruklenen) return; // sürüklerken kartlar yerinden oynamasın, bırakınca çizilir
  const gecis = gecisHazirla();
  const guncel = kartlar().filter((i) => guncelMi(i) && !ertelendiMi(i) && !(hakemIsi(i) && ertelendiMi(hakemIsi(i))));
  const ertelenen = kartlar().filter((i) => ertelendiMi(i) && gorunurMu(i)).sort((a, b) => a.ertele - b.ertele); // en erken dönecek başta
  const seslenen = guncel.filter((i) => bekliyorMu(i) && !i.sessiz).length;
  const sira = Object.keys(DURUM);
  const gorunen = guncel.filter(gorunurMu);
  const arsiv = kartlar().filter((i) => i.arsiv && gorunurMu(i)).sort((a, b) => b.zaman - a.zaman);
  const eski = kartlar().filter((i) => !i.arsiv && !guncelMi(i) && gorunurMu(i)).sort((a, b) => b.zaman - a.zaman);

  const web = veri.webOturumlari.filter((o) => !webBulunan || webBulunan.has(o.id));

  navigator.setAppBadge?.(seslenen).catch(() => {}); // uygulama simgesindeki sayı
  document.title = `${seslenen ? `(${seslenen}) ` : ''}HarMan ${veri.surum}`;
  ciz($('#sayilar'), sira.map((d) => [d, guncel.filter((i) => i.durum === d).length]).filter((x) => x[1]).map(([d, n]) => `<span class="b ${DURUM[d][2]}" title="${n} ${DURUM[d][1]}"><i>${DURUM[d][0]}</i>${n}<span> ${DURUM[d][1]}</span></span>`).join(''));

  ciz(
    $('#isler'),
    // Kartlar açıldıkları sırada durur; yerlerini yalnız kullanıcı sürükleyerek değiştirir.
    (gorunen.length ? `<section class="g">${kartVeGruplar(gorunen)}</section>` : '') ||
      `<p class="bos">${bulunan ? (ertelenen.length || eski.length || arsiv.length || web.length ? 'Ana ekranda eşleşme yok, bulunanlar aşağıda.' : 'Aramana uyan iş yok.') : ertelenen.length ? 'Seni bekleyen iş yok, ertelediklerin aşağıda.' : 'Henüz iş yok. Aşağıya ne yapılacağını yaz, Kâhya rençberleri açsın.'}</p>`
  );
  ciz($('#ertelenen'), ertelenen.map(ertelenenSatir).join(''));
  $('#ertelenen').hidden = !ertelenen.length;
  const kartlariYaz = (l) => `<div class="g">${l.map(kart).join('')}</div>`;
  ciz(
    $('#alt'),
    grup('gecmis', bulunan ? 'Geçmişte bulunanlar' : 'Geçmiş', gecmisAcik, !!bulunan, eski, kartlariYaz) +
      grup('arsiv', bulunan ? 'Arşivde bulunanlar' : 'Arşiv', arsivAcik, !!bulunan, arsiv, kartlariYaz) +
      grup('webAc', webBulunan ? 'Web arayüzünde bulunanlar' : 'Web arayüzündeki oturumlar', webAcik, !!webBulunan, web, (l) =>
        `<ul class="web">${l.map((o) => `<li>${esc(o.ad)} <span>${esc(o.hesapAd)} · ${esc(webDurumu(o))}</span>${webBulunan?.get(o.id) ? `<small>… ${esc(webBulunan.get(o.id))} …</small>` : ''}</li>`).join('')}</ul>`, 'yalnız liste, buradan yönetilmez')
  );
  haberlesmeyiKaydir();
  if (gecis.length) gecisOynat(gecis);
  gruplariDoldur();

  ciz(
    $('#secim'),
    secili.size
      ? `<b>${secili.size} seçili</b>${Object.entries(TOPLU).map(([k, t]) => { const n = topluIsler(k).length; return !n && t.gizli ? '' : `<button class="t${k}" data-toplu="${k}" ${n && !topluSuruyor ? '' : 'disabled'}>${t.ad}${n && n < secili.size ? ` (${n})` : ''}</button>`; }).join('')}<button id="secimKaldir" title="Seçimi kaldır" aria-label="Seçimi kaldır">✕</button>`
      : ''
  );

  const sayilan = guncel.filter((i) => i.durum !== 'iptal');
  const top = sayilan.map(adim).reduce((a, [b, t]) => [a[0] + b, a[1] + t], [0, 0]);
  const y = yuzde(top);
  ciz($('#toplam'), `<b>Toplam</b>${cubuk(y, 'toplam')}<b class="tp">%${y}</b><span class="ts">${top[0]} / ${top[1]} adım · ${sayilan.length} iş</span>`);

  $('#hedefler').title = `Aynı anda en fazla ${veri.ayniAnda} rençber çalışır, kalanlar sıraya girer`;
  const ork = veri.isler.find(orkMu);
  ciz(
    $('#ork'),
    ork
      ? `<div class="r ok-s ${bekliyorMu(ork) ? 'att' : ''}" data-ac="${ork.id}" title="Konuşmayı aç">${logo(ork.model, ork.durum === 'calisiyor')}<b>Kâhya</b>${rozet(ork.durum)}<p>${esc(ork.durum === 'calisiyor' && ork.sonArac ? ork.sonArac : ork.ozet)}</p>${dugmeler(ork)}<button data-ac="${ork.id}">Konuşma</button></div>`
      : ''
  );
  const acik = kartlar().filter((i) => !i.arsiv && !kapaliMi(i) && !ertelendiMi(i) && gorunurMu(i));
  const hepsiAd = `${bulunan ? 'Bulunanların hepsi' : 'Bütün rençberler'} (${acik.length})`;
  ciz(
    $('#hedefler'),
    [
      ['oto', secili.size ? `Seçili ${secili.size} iş` : 'Kâhya'],
      ...(secili.size ? [['ork', 'Kâhya']] : []),
      ['hepsi', hepsiAd],
      ['calisan', `Çalışanlar (${acik.filter((i) => i.durum === 'calisiyor').length})`],
      ['yeni', 'Yeni iş olarak'],
    ]
      .map(([k, ad]) => `<button type="button" class="f ${hedef === k ? 'on' : ''}" aria-pressed="${hedef === k}" data-hedef="${k}">${ad}</button>`)
      .join('')
  );
  $('#toplu').metin.placeholder = orkeMi() ? 'Kâhya’ya yaz, işi bölüp rençberlere versin…' : hedef === 'yeni' ? 'Yeni işin görevini yaz…' : `${hedefIsler().length} rençbere aynı mesajı yaz…`;
  ekleriCiz();
  kotaCiz();
  if (ipucuYeri && !ipucuYeri.isConnected) ipucuGoster(null); // düğme yeniden çizildi
  if ($('#ayarPen').open) apiListeCiz();
  if ($('#yeniIs').open) hesaplariCiz(); // ev makinesi bu sırada bağlanabilir
  if (denetimIs && $('#denetimPen').open) dene(denetimCiz);
  dene(detayCiz);
  if (akisIs) dene(akisCiz);
  oturumKaydet();
}

const SIMGE = {
  pin: 'M6 2.500h4M6.500 2.500v4L4.500 9h7l-2-2.500v-4M8 9v4.500',
  yazisma: 'M2.500 3h8v6h-5l-3 2.500zM12 6h1.500v7.500L11 11.500H6.500V11',
  hakem: 'M8 2.500v11M4.500 13.500h7M3 4.500h10M3 4.500 1.500 9a1.800 1.800 0 0 0 3 0zM13 4.500 11.500 9a1.800 1.800 0 0 0 3 0z',
  bol: 'M8 13.5V9M8 9 3.5 5.5M8 9l4.5-3.5M3.5 8.5v-3h3M12.5 8.5v-3h-3',
  mik: 'M8 2.5a1.8 1.8 0 0 1 1.8 1.8v3.4a1.8 1.8 0 0 1-3.6 0V4.3A1.8 1.8 0 0 1 8 2.5M4.2 7.5a3.8 3.8 0 0 0 7.6 0M8 11.3v2.2',
  atac: 'M13 7.4 7.9 12.5a3 3 0 0 1-4.3-4.3l5.4-5.4a2 2 0 0 1 2.9 2.9l-5.4 5.3a1 1 0 0 1-1.4-1.4L9.9 4.8',
  liste: 'M3 4h.01M3 8h.01M3 12h.01M6 4h7.5M6 8h7.5M6 12h7.5', telefon: 'M5 2h6v12H5zM7.5 12h1', dis: 'M9.5 3H13v3.5M13 3 7.5 8.5M11 9.5V13H3V5h3.5',
  dur: 'M4.5 4.5h7v7h-7z', tamam: 'M3.5 8.5 6.5 11.5 12.5 4.5', iptal: 'M8 2.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M4.2 11.8l7.6-7.6',
  saat: 'M8 2.8a5.2 5.2 0 1 1 0 10.4A5.2 5.2 0 0 1 8 2.8M8 5v3.2l2.2 1.3', geri: 'M6 4 3 7l3 3M3 7h6.2a3.3 3.3 0 0 1 0 6.6H6.5',
  cikis: 'M9.500 3H3.500v10h6M7 8h6.500M11 5.500 13.500 8 11 10.500', indir: 'M8 2.500v7.500M5 7.200 8 10.200l3-3M3 13.300h10',
  ayar: 'M2.5 4.5h6M11.5 4.5h2M2.5 11.5h2M7.5 11.5h6M10 3v3M6 10v3',
  zil: 'M4 11.2V7.2a4 4 0 0 1 8 0v4l1 1H3zM6.8 14h2.4', sessiz: 'M4 11.2V7.2a4 4 0 0 1 8 0v4l1 1H3zM6.8 14h2.4M2.2 2.2l11.6 11.6',
  arsiv: 'M2.5 3h11v3h-11zM3.5 6v7h9V6M6.5 8.5h3', cikar: 'M2.5 3h11v3h-11zM3.5 6v7h9V6M8 11.5v-4M6.3 9 8 7.3 9.7 9', yeni: 'M8 3v10M3 8h10',
  sil: 'M3 4.5h10M6.5 4V2.8h3V4M4.5 4.5l.6 8.7h5.8l.6-8.7M6.8 7v4M9.2 7v4', kapat: 'M4 4l8 8M12 4l-8 8',
  ay: 'M13 9.6A5.4 5.4 0 0 1 6.4 3 5.4 5.4 0 1 0 13 9.6z', gunes: 'M8 5.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6M8 1.6v1.3M8 13.1v1.3M1.6 8h1.3M13.1 8h1.3M3.5 3.5l.9.9M11.6 11.6l.9.9M12.5 3.5l-.9.9M4.4 11.6l-.9.9',
  satirlar: 'M2.5 3.5h11M2.5 8h11M2.5 12.5h11', kartlar: 'M2.5 2.5h4.5v4.5H2.5zM9 2.5h4.5v4.5H9zM2.5 9h4.5v4.5H2.5zM9 9h4.5v4.5H9z',
  buyut: 'M9.5 3H13v3.5M13 3 9 7M6.5 13H3V9.5M3 13l4-4', kucult: 'M12.5 7H9V3.5M9 7l4-4M3.5 9H7v3.5M7 9l-4 4',
};
const simge = (ad) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${SIMGE[ad]}"/></svg>`;
// Tam ekran seçimi cihaza özeldir (telefonda panel zaten ekranı kaplar).
let tamEkran = false;
try { tamEkran = localStorage.getItem('tamEkran') === '1'; } catch {}
function tamEkranYap(ac) {
  tamEkran = ac;
  try { localStorage.setItem('tamEkran', ac ? '1' : '0'); } catch {}
  $('#detay').classList.toggle('tam', ac);
  panelYerlestir();
  dene(detayCiz);
}
$('#detay').classList.toggle('tam', tamEkran);

// Panelin genişliği ve sabitliği; seçimler cihaza özel. Sabitken sayfa (üst satır, kartlar, alt satır) kalan alana dizilir.
const PANEL_EN = 640, PANEL_AZ = 380, SAYFA_AZ = 420;
let panelEn = PANEL_EN;
let pinli = false;
try { panelEn = +localStorage.getItem('panelEn') || PANEL_EN; pinli = localStorage.getItem('panelPin') === '1'; } catch {}
const sabitMi = () => pinli && !tamEkran && innerWidth >= 1000;
const panelEnCok = () => Math.max(PANEL_AZ, innerWidth - (sabitMi() ? SAYFA_AZ : 40));
function panelYerlestir() {
  const en = Math.round(Math.min(panelEnCok(), Math.max(PANEL_AZ, panelEn)));
  const sabit = sabitMi() && !!acikIs;
  const alanlar = sabit === document.body.classList.contains('sabit') ? [] : [$('#isler'), $('#alt')].map((a) => [a, kartYerleri(a)]);
  document.documentElement.style.setProperty('--panel-en', en + 'px');
  document.body.classList.toggle('sabit', sabit);
  const t = $('#dTut');
  t.ariaValueNow = en;
  t.ariaValueMin = PANEL_AZ;
  t.ariaValueMax = Math.round(panelEnCok());
  for (const [a, yerler] of alanlar) kartlariKaydir(a, yerler);
  gruplariDoldur();
}
function panelEnYap(en) {
  panelEn = Math.min(panelEnCok(), Math.max(PANEL_AZ, en));
  panelYerlestir();
}
const panelEnKaydet = () => { try { localStorage.setItem('panelEn', Math.round(panelEn)); } catch {} };
$('#dTut').addEventListener('pointerdown', (o) => {
  if (o.button) return;
  o.preventDefault();
  const t = o.currentTarget;
  const kayma = $('#detay').getBoundingClientRect().left - o.clientX;
  t.setPointerCapture(o.pointerId);
  document.body.classList.add('boyutlaniyor');
  const cek = (e) => panelEnYap(document.documentElement.clientWidth - e.clientX - kayma); // kaydırma çubuğu hariç
  const birak = () => {
    t.removeEventListener('pointermove', cek);
    document.body.classList.remove('boyutlaniyor');
    panelEnKaydet();
  };
  t.addEventListener('pointermove', cek);
  t.addEventListener('lostpointercapture', birak, { once: true });
});
$('#dTut').addEventListener('dblclick', () => { panelEnYap(PANEL_EN); panelEnKaydet(); });
$('#dTut').addEventListener('keydown', (o) => {
  const y = { ArrowLeft: 40, ArrowRight: -40 }[o.key];
  if (!y) return;
  o.preventDefault();
  panelEnYap($('#detay').offsetWidth + y);
  panelEnKaydet();
});
addEventListener('resize', panelYerlestir);

// Üst satırdaki tek menü
const menuYazisi = (simgeAdi, ad, ek = '') => `${simge(simgeAdi)}<span>${ad}</span>${ek && `<small>${ek}</small>`}`;
$('#menu').innerHTML = simge('satirlar');
$('#ayarlar').innerHTML = menuYazisi('ayar', 'Ayarlar');
$('#ayarlar').addEventListener('click', () => ayarAc());
$('#cikis').innerHTML = menuYazisi('cikis', 'Çıkış');
$('#yukle').innerHTML = menuYazisi('indir', 'Uygulamayı yükle');
$('#menuPen').addEventListener('click', (o) => { if (o.target.closest('button')) $('#menuPen').hidePopover(); });
$('#menuPen').addEventListener('toggle', (o) => {
  if (o.newState !== 'open') return;
  $('#mSurum').textContent = 'HarMan ' + veri.surum;
  const d = $('#menu').getBoundingClientRect(), p = $('#menuPen');
  p.style.top = d.bottom + 6 + 'px';
  p.style.left = Math.max(10, d.right - p.offsetWidth) + 'px';
});

// Açık/koyu görünüm (tema.js)
function temaCiz() {
  const koyu = document.documentElement.dataset.tema === 'koyu';
  const d = $('#tema');
  d.innerHTML = menuYazisi(koyu ? 'gunes' : 'ay', koyu ? 'Açık görünüme geç' : 'Koyu görünüme geç');
}
$('#tema').addEventListener('click', () => temaDegistir());
addEventListener('tema', temaCiz);
temaCiz();

// Kart ya da liste görünümü; seçim cihaza özel.
let liste = false;
try { liste = localStorage.getItem('gorunum') === 'liste'; } catch {}
function gorunumCiz() {
  document.body.classList.toggle('liste', liste);
  const d = $('#gorunum');
  d.innerHTML = menuYazisi(liste ? 'kartlar' : 'liste', liste ? 'Kart görünümüne geç' : 'Liste görünümüne geç');
}
$('#gorunum').addEventListener('click', () => {
  const alanlar = [$('#isler'), $('#alt')].map((a) => [a, kartYerleri(a)]);
  liste = !liste;
  try { localStorage.setItem('gorunum', liste ? 'liste' : 'kart'); } catch {}
  gorunumCiz();
  for (const [a, yerler] of alanlar) kartlariKaydir(a, yerler);
  gruplariDoldur();
});
gorunumCiz();

async function detayCiz() {
  const i = veri.isler.find((x) => x.id === acikIs);
  detayGoster(!!i);
  if (!i) return;
  const y = isYuzdesi(i);
  ciz(
    $('#dUst'),
    `<div class="r">${kimlik(i)}<h3><span class="d-ad" title="${esc(isAdi(i))}">${esc(isAdi(i))}</span><span class="alt-ad"><em>${esc(aracHesap(i.arac, i.hesapAd))}${i.sonModel ? ' · ' + esc(modelAdi(i.sonModel)) : ''}${i.maliyet ? ` · ${i.maliyet.toLocaleString('tr-TR', { maximumSignificantDigits: 2 })} $` : ''}${grupBul(i.grup) ? ' · ' + esc(grupBul(i.grup).ad) : ''}</em>${orkMu(i) ? '' : kalem(i)}</span>${i.karakter ? `<small class="d-kar">${esc(i.karakter)}</small>` : ''}</h3><span class="d-pencere"><button id="dPin" title="${pinli ? 'Sabitlemeyi kaldır' : 'Paneli sabitle'}" aria-label="Paneli sabitle" aria-pressed="${pinli}">${simge('pin')}</button><button id="dTam" title="${tamEkran ? 'Küçült' : 'Tam ekran'}" aria-label="Tam ekran" aria-pressed="${tamEkran}">${simge(tamEkran ? 'kucult' : 'buyut')}</button><button id="dKapat" title="Kapat" aria-label="Kapat">${simge('kapat')}</button></span></div>
     <div class="r p">${isRozeti(i)}${hakemEtiketi(i)}${kaynakRozeti(i)}<div class="s">${i.hakem ? `${hakemDurumu(i.hakem)} · ` : ''}${altSatir(i)}</div>${cubuk(y, 'd-' + i.id)}<b>%${y}</b></div>
     ${i.adimlar.length ? `<details><summary>Adımlar</summary><ol>${i.adimlar.map((a) => `<li class="${a.bitti ? 'ok' : ''}">${a.bitti ? '✓' : '○'} ${esc(a.ad)}</li>`).join('')}</ol></details>` : ''}`
  );
  ciz($('#dDugme'), dugmeler(i)); // ajanın sorduğu sorunun cevapları
  ciz(
    $('#dModel'),
    `<label>Model<select data-model="model" data-is="${i.id}">${secenekler(modelListesi(i.hesap), i.secModel)}</select></label><label>Çaba<select data-model="caba" data-is="${i.id}">${secenekler(CABA_AD, i.secCaba)}</select></label>`
  );
  const surer = ['calisiyor', 'sirada'].includes(i.durum);
  const arac = (ad, simgeAdi, veriler, ek = '') => `<button ${veriler} ${ek}>${simge(simgeAdi)}<span>${ad}</span></button>`;
  ciz(
    $('#dArac'),
    arac('Yapılan işler', 'liste', `data-akis="${i.id}"`) +
      (hakemGrubuBul(i) ? arac('Hakem ayarı', 'hakem', `data-hakem-grup="${hakemGrubuBul(i).id}"`) : hakemIsi(i) ? arac('Hakem ayarı', 'hakem', `data-hakem="${i.hakemlik}"`) : '') +
      (hakemGrubuBul(i) ? arac('Denetim yazışması', 'yazisma', `data-denetim-grup="${hakemGrubuBul(i).id}"`) : '') +
      (i.hakem || hakemIsi(i) ? arac('Denetim yazışması', 'yazisma', `data-denetim="${i.hakem ? i.id : i.hakemlik}"`) : '') +
      (i.telefon?.url
        ? `<a href="${esc(i.telefon.url)}" target="_blank" rel="noopener noreferrer">${simge('dis')}<span>claude.ai</span></a>` + arac('Panele al', 'telefon', `data-telefon="${i.id}"`)
        : surer || i.uzak || i.hakemlik || i.model !== 'claude' ? '' : arac('Telefonda aç', 'telefon', `data-telefon="${i.id}" data-tac="1"`, 'title="İş claude.ai/code ve mobil uygulamada görünür, oradan devam edebilirsin"')) +
      (orkMu(i) || i.hakemlik || i.uzak || i.arsiv ? '' : arac('Hakem ata', 'hakem', `data-hakem="${i.id}"`, i.hakem ? 'disabled title="Hakem atanmış"' : 'title="İşi denetleyecek ayrı bir rençber"') + (i.hakem && !surer && i.hakem.durum !== 'denetliyor' ? arac('Şimdi denetle', 'tamam', `data-denetle="${i.id}"`) : '')) +
      (!orkMu(i) && !i.hakemlik && !i.grup && !i.telefon && !i.arsiv && !surer ? arac('Böl', 'bol', `data-bol="${i.id}"`, 'title="İşi birden çok rençbere böl"') : '') +
      (surer ? arac('Durdur', 'dur', `data-durdur="${i.id}"`) : !kapaliMi(i) && !orkMu(i) ? arac('Bitti', 'tamam', `data-bitir="${i.id}"`, 'title="Bitti olarak işaretle"') : '') +
      (kapaliMi(i) || orkMu(i) ? '' : arac('İptal et', 'iptal', `data-iptal="${i.id}"`)) +
      (orkMu(i) || i.arsiv || !bekliyorMu(i) ? '' : i.ertele ? arac('Zamanı değiştir', 'saat', `data-ertele="${i.id}"`) + arac('Geri al', 'geri', `data-erteleme-bitir="${i.id}"`) : arac('Ertele', 'saat', `data-ertele="${i.id}"`)) +
      (orkMu(i) || i.arsiv || (kapaliMi(i) && !i.sessiz) ? '' : arac(sessizAdi(i), i.sessiz ? 'zil' : 'sessiz', `data-sessiz="${i.id}"`)) +
      (orkMu(i) || (!i.arsiv && suruyorMu(i)) ? '' : arac(i.arsiv ? 'Arşivden çıkar' : 'Arşivle', i.arsiv ? 'cikar' : 'arsiv', `data-arsiv="${i.id}"`)) +
      arac(orkMu(i) ? 'Yeni konuşma' : 'Sil', orkMu(i) ? 'yeni' : 'sil', `data-sil="${i.id}"`, orkMu(i) ? '' : 'class="d-sil"')
  );
  if (acikSurum === i.surum) return;
  const k = await yukle(i.id);
  if (acikIs !== i.id) return;
  acikSurum = i.surum;
  kayitlariCiz(EKRAN.konusma, k);
  await eskileriGetir(EKRAN.konusma);
}

const zamanYaz = (z) => (bugunMu(z) ? saat(z) : new Date(z).toLocaleString('tr-TR'));
const mesajHtml = (m) => `<div class="msg ${m.kim}"><small>${{ sen: 'Sen', ork: 'Kâhya', hata: 'Hata', arkadas: esc(m.kimden) + ' yazdı' }[m.kim] || (veri.isler.some((i) => orkMu(i) && i.id === acikIs) ? 'Kâhya' : 'Rençber')} · ${zamanYaz(m.zaman)}</small>${m.kim === 'ajan' ? `<div class="md">${bicimle(m.metin)}</div>` : esc(m.metin)}${m.ekler?.length ? `<div class="ekler">${m.ekler.map(ekGoster).join('')}</div>` : ''}</div>`;
const ekGoster = (e) => {
  const u = '/api/ek?id=' + encodeURIComponent(e.id);
  if (e.tur === 'image') return `<a href="${u}" target="_blank" rel="noopener" title="${esc(e.ad)}"><img src="${u}" alt="${esc(e.ad)}" loading="lazy"></a>`;
  if (e.tur === 'audio') return `<audio controls preload="none" src="${u}" title="${esc(e.ad)}"></audio>`;
  return `<a class="dosya" href="${u}" download>${esc(e.ad)} · ${boyYaz(e.boy)}</a>`;
};
function altaKaydirarak(kutu, degistir) {
  const altta = !kutu.innerHTML || kutu.scrollHeight - kutu.scrollTop - kutu.clientHeight < 80;
  degistir();
  if (altta) kutu.scrollTop = kutu.scrollHeight;
}

// İşin kayıtları: l, konuşmanın bas. kayıttan sonuna kadar olan kısmıdır. Açılışta yalnız son sayfa gelir,
// yukarı kaydırdıkça eskiler (eskileriGetir), iş ilerledikçe yeniler (yukle) eklenir.
const SAYFA = 40;
const kayitlar = new Map();
function yukle(id) {
  if (!kayitlar.has(id)) kayitlar.set(id, { l: [], bas: null, surum: -1, suren: null, eski: null });
  const k = kayitlar.get(id);
  const guncelSurum = () => veri.isler.find((i) => i.id === id)?.surum;
  k.suren ??= (async () => {
    while (guncelSurum() !== undefined && k.surum !== guncelSurum()) {
      const surum = guncelSurum();
      const y = await api(`/api/is?id=${id}&${k.bas === null ? 'adet=' + SAYFA : 'sonra=' + (k.bas + k.l.length)}`);
      k.bas ??= y.bas;
      k.l.push(...y.mesajlar);
      k.surum = surum;
    }
    return k;
  })().finally(() => (k.suren = null));
  return k.suren;
}
function eskiSayfa(id, k) {
  k.eski ??= api(`/api/is?id=${id}&once=${k.bas}&adet=${SAYFA}`)
    .then((y) => { k.l.unshift(...y.mesajlar); k.bas = y.bas; })
    .finally(() => (k.eski = null));
  return k.eski;
}

// Konuşma ekranı ve “Yapılan işler” aynı kayıtları gösterir; bas/son: ekrana yazılmış aralık.
const EKRAN = {
  konusma: { kutu: '#dMesaj', is: () => acikIs, bas: null, son: null, ekle: (kutu, l) => kutu.insertAdjacentHTML('beforeend', l.filter((m) => !['arac', 'cikti'].includes(m.kim)).map(mesajHtml).join('')) },
  yapilan: { kutu: '#aListe', is: () => akisIs, bas: null, son: null, ekle: (kutu, l) => yapilanEkle(kutu, l) },
};
function ekraniBosalt(e) {
  e.bas = e.son = null;
  $(e.kutu).innerHTML = '';
}
// Yalnız eksik kayıtlar eklenir; açılmış çıktılar kapanmaz, okunan yer kaymaz.
function kayitlariCiz(e, k) {
  const kutu = $(e.kutu);
  const ilk = e.son === null;
  if (ilk) e.bas = e.son = k.bas;
  if (k.bas < e.bas) {
    const parca = document.createElement('div');
    e.ekle(parca, k.l.slice(0, e.bas - k.bas));
    const alttan = kutu.scrollHeight - kutu.scrollTop;
    kutu.prepend(...parca.childNodes);
    kutu.scrollTop = kutu.scrollHeight - alttan;
    e.bas = k.bas;
  }
  const yeni = k.l.slice(e.son - k.bas);
  if (!yeni.length) return;
  const onceki = kutu.childElementCount;
  altaKaydirarak(kutu, () => e.ekle(kutu, yeni));
  e.son = k.bas + k.l.length;
  if (!ilk) belir([...kutu.children].slice(onceki));
}
// Ekranın üstüne yaklaşıldıysa (ya da ekran dolmadıysa) bir önceki sayfayı getirir.
async function eskileriGetir(e) {
  const id = e.is();
  const k = kayitlar.get(id);
  const kutu = $(e.kutu);
  if (!k || e.bas === null || e.suren) return;
  e.suren = true;
  try {
    while (e.is() === id && kutu.clientHeight && kutu.scrollTop < 300 && e.bas > 0) {
      if (k.bas >= e.bas) {
        kutu.classList.add('eskiler');
        await eskiSayfa(id, k);
      }
      if (e.is() === id && e.bas !== null) kayitlariCiz(e, k);
    }
  } finally {
    e.suren = false;
    kutu.classList.remove('eskiler');
  }
  if (e.is() && e.is() !== id) return eskileriGetir(e); // bu arada başka iş açıldı
}
for (const e of Object.values(EKRAN)) $(e.kutu).addEventListener('scroll', () => { if ($(e.kutu).scrollTop < 300) dene(() => eskileriGetir(e)); }, { passive: true });

// ---------- yapılan işler penceresi ----------
let akisIs = null;
const sahipsizCikti = new Map(); // aracı henüz yüklenmemiş eski sayfada kalan çıktılar
function akisAc(id) {
  bakildi(id);
  akisIs = id;
  sahipsizCikti.clear();
  ekraniBosalt(EKRAN.yapilan);
  pencereAc($('#akis'));
  dene(akisCiz);
}
async function akisCiz() {
  const i = veri.isler.find((x) => x.id === akisIs);
  if (!i) return;
  const y = isYuzdesi(i);
  ciz(
    $('#aUst'),
    `<div class="r">${kimlik(i)}<h3>${esc(i.ad)}<em>Yapılan işler</em></h3>${rozet(i.durum)}<button id="aKapat" aria-label="Kapat">✕</button></div>
     <div class="r p">${cubuk(y, 'a-' + i.id)}<b>%${y}</b></div><div class="r alt-sat">${kaynakRozeti(i)}<div class="s">${altSatir(i)}</div></div>`
  );
  ciz($('#aSimdi'), i.durum === 'calisiyor' ? `<span class="nokta"></span>${esc(i.sonArac || i.ozet)}` : esc(i.ozet));
  const k = await yukle(i.id);
  if (akisIs !== i.id) return;
  kayitlariCiz(EKRAN.yapilan, k);
  await eskileriGetir(EKRAN.yapilan);
}
function ciktiYaz(satir, m) {
  satir.classList.add(m.hata ? 'hatali' : 'tamam');
  satir.insertAdjacentHTML('beforeend', `<pre class="cikti">${esc(m.metin || '(çıktı yok)')}</pre>`);
}
function yapilanEkle(kutu, l) {
  const bul = (arac) => kutu.querySelector(`[data-arac="${CSS.escape(arac)}"]`);
  for (const m of l) {
    if (m.kim === 'cikti') {
      const satir = bul(m.arac);
      if (satir) ciktiYaz(satir, m);
      else sahipsizCikti.set(m.arac, m);
    } else if (m.kim === 'arac') {
      const ad = m.ad.replace(/^mcp__(.+?)__/, '$1 · ');
      kutu.insertAdjacentHTML('beforeend', `<details class="is ${m.alt ? 'alt' : ''}" data-arac="${esc(m.arac)}"><summary><b>${esc(ad)}</b> <span>${esc(m.aciklama || m.metin.split('\n')[0])}</span><time>${zamanYaz(m.zaman)}</time></summary><pre>${esc(m.metin)}</pre></details>`);
      const cikti = sahipsizCikti.get(m.arac);
      if (cikti) { ciktiYaz(kutu.lastElementChild, cikti); sahipsizCikti.delete(m.arac); }
    } else kutu.insertAdjacentHTML('beforeend', mesajHtml(m));
  }
}

// Panel açıkken başka işe geçilince önce eskisi kapanır, sonra yenisi açılır. Kapanırken yapılan yeni seçim sonuncusudur.
let gecisteki = null; // { id }: eski panel kapanıyor
function isAc(id) {
  if (gecisteki) return void (gecisteki.id = id);
  const d = $('#detay');
  if (!id || !acikIs || id === acikIs || d.hidden || d.inert) return isAcSimdi(id);
  gecisteki = { id };
  oyna(d, {}, {
    xPercent: 100, duration: 0.2, ease: 'power2.in', clearProps: '',
    onComplete: () => {
      const { id: sonraki } = gecisteki;
      gecisteki = null;
      d.hidden = d.inert = true;
      isAcSimdi(sonraki);
    },
  });
}
function isAcSimdi(id) {
  if (id !== acikIs && dikte && !dikte.anahtar) dikteBitir(); // başka işin kutusuna yazılmasın
  if (id && id === acikIs && EKRAN.konusma.son !== null) return; // zaten açık
  bakildi(acikIs); // kapanan konuşmaya az önce bakılıyordu
  bakildi(id);
  acikIs = id;
  acikSurum = -1;
  panelYerlestir();
  if (id) { // kapanırken içerik, ekran kayıp gidene kadar kalır
    ekraniBosalt(EKRAN.konusma);
    $('#dMetin').value = taslak['d-' + id] || '';
    ekleriCiz();
  }
  oturumKaydet();
  dene(detayCiz);
}

// ---------- dosya ekleme ----------
// Dosya seçilir seçilmez yüklenir, mesaj gönderilince numarasıyla eklenir. Anahtar: k-<iş> kart, d-<iş> konuşma, toplu, yeni.
const ekli = {}; // anahtar -> [{ id, ad, boy, tur, yuzde, hata, bitti, url }]
const EK_BOY = 50 * 1024 * 1024;
const EK_SAYI = 10;
document.querySelectorAll('.atac').forEach((d) => (d.innerHTML = simge('atac')));
const boyYaz = (b) => (b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1024 / 1024).toFixed(1) + ' MB');
const ekVar = (k) => !!ekli[k]?.length;
const bosYazi = (k) => (ekVar(k) ? `${ekli[k].length} dosya ekli` : 'Cevap yaz…');
const ekTaslak = () => Object.fromEntries(Object.entries(ekli).map(([k, l]) => [k, l.filter((e) => e.id).map(({ id, ad, boy, tur }) => ({ id, ad, boy, tur }))]).filter(([, l]) => l.length));
const formAnahtari = (f) => (f?.dataset.form ? 'k-' + f.dataset.form : f?.id === 'toplu' ? 'toplu' : f?.id === 'yForm' ? 'yeni' : f?.id === 'dForm' && acikIs ? 'd-' + acikIs : null);
function ekleriCiz() {
  for (const y of document.querySelectorAll('[data-ekler]')) {
    const k = y.dataset.ekler === 'd' ? 'd-' + acikIs : y.dataset.ekler;
    const html = (ekli[k] || []).map((e, n) => `<span class="ek ${e.hata ? 'hatali' : ''}" title="${esc(e.hata || e.ad)}">${e.tur === 'image' ? `<img src="${e.url || '/api/ek?id=' + esc(e.id)}" alt="">` : ''}<span>${esc(e.ad)}</span><i>${e.hata ? 'yüklenemedi' : e.id ? boyYaz(e.boy) : '%' + e.yuzde}</i><button type="button" data-ek-sil="${esc(k)}" data-n="${n}" aria-label="${esc(e.ad)} dosyasını kaldır">✕</button></span>`).join('');
    if (y.dataset.html !== html) y.innerHTML = y.dataset.html = html;
    const alan = y.closest('.yaz');
    if (!alan) continue;
    alan.classList.toggle('ekli', ekVar(k));
    const a = alan.querySelector('textarea');
    if (document.activeElement !== a && !alan.classList.contains('dinler')) a.placeholder = bosYazi(k);
  }
}
function ekYukle(k, dosyalar) {
  const l = (ekli[k] ??= []);
  for (const d of dosyalar) {
    if (l.length >= EK_SAYI) { bildir(`Bir mesaja en fazla ${EK_SAYI} dosya eklenir.`); break; }
    if (d.size > EK_BOY) { bildir(`“${d.name}” çok büyük, en fazla 50 MB.`); continue; }
    // Yapıştırılan ekran görüntülerinin hepsi "image.png" adıyla gelir.
    const ad = /^image\.\w+$/i.test(d.name) ? `ekran-goruntusu-${new Date().toLocaleTimeString('tr-TR').replace(/\D/g, '')}${d.name.slice(5)}` : d.name;
    const resim = /^image\/(png|jpeg|gif|webp)$/.test(d.type);
    const e = { ad, boy: d.size, tur: resim ? 'image' : 'dosya', yuzde: 0, url: resim ? URL.createObjectURL(d) : null };
    l.push(e);
    e.bitti = new Promise((coz) => {
      const x = (e.istek = new XMLHttpRequest());
      x.open('POST', '/api/ek?ad=' + encodeURIComponent(ad));
      x.setRequestHeader('Content-Type', 'application/octet-stream');
      x.upload.onprogress = (o) => { if (o.lengthComputable) { e.yuzde = Math.floor((o.loaded / o.total) * 99); ekleriCiz(); } };
      x.onloadend = () => {
        if (x.status === 401) location.reload();
        let j = {};
        try { j = JSON.parse(x.responseText); } catch {}
        if (x.status === 200) Object.assign(e, { id: j.id, ad: j.ad, tur: j.tur });
        else if (l.includes(e)) { e.hata = j.hata || 'Bağlantı koptu'; gunluk('uyari', 'dosya yüklenemedi: ' + e.hata); }
        ekleriCiz();
        oturumKaydet();
        coz();
      };
      x.send(d);
    });
  }
  ekleriCiz();
}
// Yüklemelerin bitmesini bekler, numaralarını verir.
async function ekleriTopla(k) {
  const l = ekli[k];
  if (!l?.length) return undefined;
  if (l.some((e) => !e.id && !e.hata)) bildir('Dosya yükleniyor, bitince gönderilecek…');
  await Promise.all(l.map((e) => e.bitti));
  if (l.some((e) => e.hata)) throw new Error('Yüklenemeyen dosya var; ✕ ile kaldır ya da yeniden ekle.');
  return l.map((e) => e.id);
}
function ekBosalt(k) {
  for (const e of ekli[k] || []) if (e.url) URL.revokeObjectURL(e.url);
  delete ekli[k];
  ekleriCiz();
  oturumKaydet();
}
let ekHedef = null;
$('#ekSec').addEventListener('change', (o) => {
  if (ekHedef) ekYukle(ekHedef, [...o.target.files]);
  o.target.value = '';
});
document.addEventListener('click', (o) => {
  const s = o.target.closest('[data-ek-sil]');
  if (s) {
    o.preventDefault();
    const [e] = ekli[s.dataset.ekSil].splice(+s.dataset.n, 1);
    if (!e.id) e.istek?.abort();
    if (!ekVar(s.dataset.ekSil)) ekBosalt(s.dataset.ekSil);
    ekleriCiz();
    return oturumKaydet();
  }
  const a = o.target.closest('.atac');
  if (!a) return;
  o.preventDefault();
  ekHedef = formAnahtari(a.form);
  if (!ekHedef) return;
  if (ekHedef.startsWith('k-')) alaniAc(ekHedef); // dosya penceresi açılınca alan küçülmesin
  $('#ekSec').click();
});
document.addEventListener('paste', (o) => {
  const d = [...(o.clipboardData?.files || [])];
  if (!d.length || o.clipboardData.getData('text/plain')) return; // Excel gibi hem yazı hem resim veren kopyada yazı yapıştırılır
  const k = formAnahtari(o.target.closest?.('form')) || ($('#yeniIs').open ? 'yeni' : acikIs ? 'd-' + acikIs : null);
  if (!k) return;
  o.preventDefault();
  ekYukle(k, d);
});
// Sürükleyip bırakma: kart, konuşma paneli, yeni iş penceresi ya da alttaki alan.
const birakYeri = (h) => h.closest?.('#yeniIs, #detay, footer, article[data-ac]');
const dosyaMi = (o) => !suruklenen && [...(o.dataTransfer?.types || [])].includes('Files');
const birakTemizle = () => document.querySelectorAll('.birak').forEach((e) => e.classList.remove('birak'));
document.addEventListener('dragover', (o) => {
  if (!dosyaMi(o)) return;
  o.preventDefault();
  const y = birakYeri(o.target);
  o.dataTransfer.dropEffect = y ? 'copy' : 'none';
  if (y?.classList.contains('birak')) return;
  birakTemizle();
  y?.classList.add('birak');
});
document.addEventListener('dragleave', (o) => { if (!o.relatedTarget) birakTemizle(); });
document.addEventListener('drop', (o) => {
  if (!dosyaMi(o)) return;
  o.preventDefault(); // tarayıcı dosyayı sayfanın yerine açmasın
  birakTemizle();
  const y = birakYeri(o.target);
  const d = [...o.dataTransfer.files];
  if (!y || !d.length) return;
  if (y.id === 'yeniIs') return ekYukle('yeni', d);
  if (y.id === 'detay') return ekYukle('d-' + acikIs, d);
  if (y.tagName === 'FOOTER') return ekYukle('toplu', d);
  const id = y.dataset.ac;
  if (y.querySelector('.yaz')?.offsetParent) { alaniAc('k-' + id); ekYukle('k-' + id, d); }
  else { isAc(id); ekYukle('d-' + id, d); } // cevap alanı olmayan kartta konuşma açılır
});

// ---------- dikte ----------
// Tarayıcının konuşma tanıması. Önce cihazın içinde tanıma denenir; yoksa ses tarayıcı firmasına (Chrome'da Google) gider ve bir kez izin istenir.
const Tanima = window.SpeechRecognition || window.webkitSpeechRecognition;
document.body.classList.toggle('diktesiz', !Tanima);
document.querySelectorAll('.mik').forEach((d) => (d.innerHTML = simge('mik')));
const DIL = 'tr-TR';
const DIKTE_HATA = {
  'not-allowed': 'Mikrofon izni verilmedi. Tarayıcının site ayarlarından izin verebilirsin.', 'service-not-allowed': 'Bu cihazda konuşma tanıma kapalı.',
  'audio-capture': 'Mikrofon bulunamadı.', network: 'Konuşma tanıma servisine ulaşılamadı.', 'language-not-supported': 'Türkçe konuşma tanıma bu cihazda yok.',
};
// Söylenen noktalama yazıya çevrilir.
const noktala = (m) =>
  m.replace(/\s*(^|\s)(soru işareti|virgül|nokta)(?=\s|$)/gi, (_, b, s) => ({ 'soru işareti': '?', virgül: ',', nokta: '.' })[s.toLocaleLowerCase('tr')]).replace(/\s*(^|\s)yeni satır(?=\s|$)\s*/gi, '\n');
async function cihazdaMi() {
  if (!Tanima.available) return false;
  const secim = { langs: [DIL], processLocally: true };
  try {
    const d = await Tanima.available(secim);
    if (d === 'available') return true;
    if (d !== 'downloadable' && d !== 'downloading') return false;
    bildir('Türkçe konuşma paketi bu cihaza indiriliyor…');
    return await Tanima.install(secim);
  } catch { return false; }
}
function dikteBitir() {
  if (!dikte) return;
  const { t } = dikte;
  dikte = null;
  t.onresult = t.onend = t.onerror = null;
  try { t.abort(); } catch {}
  document.querySelectorAll('.mik').forEach((d) => d.setAttribute('aria-pressed', false));
}
async function dikteBaslat(dugme) {
  const anahtar = dugme.dataset.mik; // kart yeniden çizilince alan değişir, anahtarıyla bulunur
  const form = dugme.form;
  const alan = () => (anahtar ? $(`[data-key="${CSS.escape(anahtar)}"]`) : form.querySelector('textarea, input[name=metin]'));
  const yerel = await cihazdaMi();
  let onay = null;
  try { onay = localStorage.getItem('dikteOnay'); } catch {}
  if (!yerel && onay !== '1') {
    if (!(await sor('Ses dışarı gönderilsin mi?', { metin: 'Bu cihazda konuşma cihazın içinde tanınamıyor. Devam edersen sesin, yazıya çevrilmek için tarayıcı firmasının sunucusuna (Chrome\'da Google) gönderilir.', evet: 'Devam et' }))) return;
    try { localStorage.setItem('dikteOnay', '1'); } catch {}
  }
  if (!alan()) return;
  if (anahtar) { alaniAc(anahtar); alan().placeholder = 'Dinliyorum…'; }
  const t = new Tanima();
  t.lang = DIL;
  t.interimResults = true;
  const dokunmatik = matchMedia('(pointer:coarse)').matches;
  t.continuous = !dokunmatik; // Android sürekli kipte sözleri yineler; orada her cümlede yeniden başlatılır
  if (yerel) t.processLocally = true;
  const yerlestir = () => {
    const a = alan();
    const y = document.activeElement === a ? a.selectionStart : a.value.length;
    Object.assign(dikte, { once: a.value.slice(0, y), sonra: a.value.slice(y), atla: dikte.sayi });
  };
  dikte = { t, anahtar, once: '', sonra: '', atla: 0, sayi: 0, yazarken: false, yerlestir, alan };
  yerlestir();
  t.onresult = (o) => {
    const a = alan();
    if (!a) return dikteBitir();
    dikte.sayi = o.results.length;
    const soz = noktala([...o.results].slice(dikte.atla).map((r) => r[0].transcript.trim()).filter(Boolean).join(' '));
    const metin = a.tagName === 'INPUT' ? soz.replace(/\n/g, ' ') : soz;
    const ara = dikte.once && metin && !/\s$/.test(dikte.once) && !/^[\s.,?]/.test(metin) ? ' ' : '';
    const bas = dikte.once + ara + metin;
    dikte.yazarken = true;
    a.value = bas + (dikte.sonra && !/^\s/.test(dikte.sonra) && metin ? ' ' : '') + dikte.sonra;
    if (document.activeElement === a) a.setSelectionRange(bas.length, bas.length); // odaksızken klavye açılmasın
    a.dispatchEvent(new Event('input', { bubbles: true })); // taslak saklansın
    dikte.yazarken = false;
    a.scrollTop = a.scrollHeight;
  };
  t.onerror = (o) => {
    if (o.error === 'no-speech' || o.error === 'aborted') return;
    gunluk('uyari', 'dikte: ' + o.error);
    dikteBitir();
    bildir(DIKTE_HATA[o.error] || 'Dikte çalışmadı: ' + o.error);
  };
  // Tanıma susunca kendiliğinden kapanır; kullanıcı durdurmadıysa sürer.
  t.onend = () => {
    if (!dikte || !alan()) return dikteBitir();
    dikte.sayi = 0;
    yerlestir();
    setTimeout(() => { if (dikte?.t === t) try { t.start(); } catch { dikteBitir(); } }, 250);
  };
  t.start();
  (anahtar ? alan().parentElement.querySelector('.mik') : dugme).setAttribute('aria-pressed', true);
}
document.addEventListener('click', (o) => {
  const d = o.target.closest('.mik');
  if (!d) return;
  o.preventDefault(); // etiketin içindeyse alanı ayrıca tetiklemesin
  const ayni = dikte && d.getAttribute('aria-pressed') === 'true';
  dikteBitir();
  if (!ayni) dene(() => dikteBaslat(d));
});
document.addEventListener('mousedown', (o) => { if (o.target.closest('.mik, .atac')) o.preventDefault(); }); // yazı alanı odağını kaybetmesin
document.addEventListener('input', (o) => { if (dikte && !dikte.yazarken && o.target === dikte.alan()) dikte.yerlestir(); }); // elle düzeltme
// Kart alanını klavye açmadan büyütür (dikte, dosya ekleme).
function alaniAc(anahtar) {
  const a = $(`[data-key="${CSS.escape(anahtar)}"]`);
  if (!a || acikAlan === anahtar) return;
  alaniKapat();
  acikAlan = anahtar;
  a.parentElement.classList.add('dinler');
  if (document.activeElement !== a) alaniOynat(a.parentElement, true);
  bakildi(anahtar.slice(2));
}
// alaniAc ile açılmış kart alanını küçültür.
function alaniKapat() {
  if (!acikAlan) return;
  const a = $(`[data-key="${CSS.escape(acikAlan)}"]`);
  acikAlan = null;
  if (!a) return;
  a.parentElement.classList.remove('dinler');
  if (document.activeElement === a) return; // odaktayken açık kalır
  a.placeholder = bosYazi(a.dataset.key);
  alaniOynat(a.parentElement, false);
}
document.addEventListener('pointerdown', (o) => {
  if (!acikAlan || o.target.closest('.yaz.dinler')) return;
  if (dikte?.anahtar) dikteBitir();
  alaniKapat();
});
document.addEventListener('submit', () => { dikteBitir(); acikAlan = null; }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) dikteBitir(); });

// ---------- kullanım sınırları ----------
const kotaSinif = (y) => (y >= 90 ? 'k-dolu' : y >= 75 ? 'k-uyari' : '');
// Sıfırlanma anı geçtiyse eldeki yüzde eskidir; yenisi gelene kadar 0 sayılır.
const kotaYuzde = (s) => (s.sifir && s.sifir < Date.now() ? 0 : s.yuzde);
function kotaZaman(t) {
  const d = new Date(t);
  const saat = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? saat : d.toLocaleDateString('tr-TR', { weekday: 'short' }) + ' ' + saat;
}
// İç içe iki halka: içte 5 saatlik, dışta haftalık sınır.
const kotaTur = (t) => (t === 'bes' ? '' : 'k-hafta');
function kotaHalka(h) {
  const cember = (tur, r) => {
    const s = h.kota.sinirlar.find((x) => x.tur === tur);
    const y = s ? kotaYuzde(s) : 0;
    return `<circle cx="20" cy="20" r="${r}"/>${y ? `<circle class="d ${kotaTur(tur)} ${kotaSinif(y)}" cx="20" cy="20" r="${r}" pathLength="100" stroke-dasharray="${y} 100"/>` : ''}`;
  };
  return `<svg class="halka" viewBox="0 0 40 40" aria-hidden="true">${cember('hafta', 17)}${cember('bes', 10.5)}</svg>`;
}
function kotaCiz() {
  const l = veri.hesaplar.filter((h) => !h.api && (h.kota || (h.uzak ? h.eslendi : h.giris)));
  const dolu = l.filter((h) => h.kota);
  $('#kota').hidden = !dolu.length;
  const ad = (h) => h.ad.replace(/ \(.*/, '');
  const satir = (h, tur, yazi) => { const s = h.kota.sinirlar.find((x) => x.tur === tur); return s ? `<i>${yazi}</i><b>%${kotaYuzde(s)}</b>` : ''; };
  ciz($('#kota'), dolu.map((h) => `<span>${kotaHalka(h)}${dolu.length > 1 ? `<i class="k-ad">${esc(ad(h))}</i>` : ''}<em>${satir(h, 'bes', '5 saat')}${satir(h, 'hafta', 'Hafta')}</em></span>`).join(''));
  $('#kota').title = 'Abonelik kullanım sınırları: iç halka 5 saatlik, dış halka haftalık';
  if (!$('#kotaPen').matches(':popover-open')) return;
  const sinirAdi = (t) => (t === 'bes' ? '5 saatlik' : t === 'hafta' ? 'Haftalık' : `Haftalık · ${t.slice(6)}`);
  ciz($('#kotaPen'), l.map((h) => {
    if (!h.kota) return `<section><h3>${esc(h.ad)}</h3><p>${h.uzak && !h.giris ? 'Bağlı değil.' : h.uzak && !h.kotaVerir ? 'Yüzdeleri görmek için oradaki bağlantı programı güncellenmeli.' : h.model === 'codex' ? 'İlk Codex işinden sonra görünür.' : 'Bilgi henüz alınamadı.'}</p></section>`;
    const dk = Math.floor((Date.now() - h.kota.zaman) / 60000);
    return `<section><h3>${esc(h.ad)}<small>${dk < 1 ? 'şimdi alındı' : dk < 60 ? dk + ' dk önce alındı' : kotaZaman(h.kota.zaman) + ' bilgisi'}</small></h3><div class="k-g">${kotaHalka(h)}<div>${h.kota.sinirlar.map((s) => { const y = kotaYuzde(s); return `<div class="ks ${kotaTur(s.tur)} ${kotaSinif(y)}"><div>${esc(sinirAdi(s.tur))}<small>${s.sifir ? (s.sifir < Date.now() ? 'Yenilendi' : '<span class="k-uzun">Sıfırlanma: </span>' + kotaZaman(s.sifir)) : ''}</small><b>%${y}</b></div><div class="t" role="progressbar" aria-label="${esc(sinirAdi(s.tur))}" aria-valuenow="${y}" aria-valuemin="0" aria-valuemax="100"><div style="width:${y}%"></div></div></div>`; }).join('')}</div></div></section>`;
  }).join(''));
}
$('#kotaPen').addEventListener('toggle', (o) => {
  if (o.newState !== 'open') return;
  kotaCiz();
  const d = $('#kota').getBoundingClientRect(), p = $('#kotaPen');
  p.style.top = d.bottom + 6 + 'px';
  p.style.left = Math.max(10, Math.min(d.right - p.offsetWidth, innerWidth - p.offsetWidth - 10)) + 'px';
  api('/api/kota', {}).catch(() => {}); // tazesi canlı bağlantıdan gelir
});

// ---------- ipucu ----------
// Sığmayan cevap düğmesinin ve kart başlığının tamamı, üstüne gelir gelmez yukarısında görünür.
const IPUCLU = '[data-cevap], .ad, .d-ad';
let ipucuYeri = null;
function ipucuGoster(e) {
  const k = $('#ipucu');
  const sigmiyor = e && (e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight + 2);
  ipucuYeri = sigmiyor ? e : null;
  k.hidden = !sigmiyor;
  if (!sigmiyor) return;
  k.textContent = e.textContent;
  const r = e.getBoundingClientRect();
  const x = r.left + r.width / 2 - k.offsetWidth / 2;
  k.style.left = Math.max(8, Math.min(x, innerWidth - k.offsetWidth - 8)) + 'px';
  k.style.top = (r.top - k.offsetHeight - 7 > 4 ? r.top - k.offsetHeight - 7 : r.bottom + 7) + 'px'; // yukarıda yer yoksa altta
}
document.addEventListener('pointerover', (o) => {
  if (o.pointerType === 'touch') return; // dokunuş zaten düğmeye basar
  const e = o.target.closest?.(IPUCLU) || null;
  if (e !== ipucuYeri) ipucuGoster(e);
});
document.addEventListener('focusin', (o) => { if (o.target.matches(IPUCLU) && o.target.matches(':focus-visible')) ipucuGoster(o.target); });
document.addEventListener('focusout', () => ipucuGoster(null));
document.addEventListener('pointerdown', () => ipucuGoster(null));
document.addEventListener('scroll', () => ipucuGoster(null), { capture: true, passive: true });
document.documentElement.addEventListener('pointerleave', () => ipucuGoster(null));

// ---------- olaylar ----------
const cevapla = (id, metin, k) => dene(async () => {
  await api('/api/mesaj', { idler: [id], metin, ekler: await ekleriTopla(k) });
  ekBosalt(k);
});

document.addEventListener('click', (o) => {
  const h = o.target;
  const d = h.closest('button')?.dataset || {};
  if (d.cevap) { o.preventDefault(); return cevapla(d.is, d.cevap, (h.closest('#detay') ? 'd-' : 'k-') + d.is); }
  if (d.hedef) { hedef = d.hedef; return hepsiniCiz(); }
  if (d.iptal) {
    const i = veri.isler.find((x) => x.id === d.iptal);
    return dene(async () => {
      if (i.durum === 'calisiyor' && !(await sor('İş iptal edilsin mi?', { metin: `“${i.ad}” şu an çalışıyor, durdurulacak. Yeniden yazarsan kaldığı yerden sürer.`, evet: 'İptal et', tehlikeli: true }))) return;
      await api('/api/iptal', { id: i.id });
    });
  }
  if (d.sil) {
    const i = veri.isler.find((x) => x.id === d.sil);
    return dene(async () => {
      const onay = orkMu(i)
        ? await sor('Yeni konuşma başlasın mı?', { metin: 'Kâhya’nın bu konuşması kapanır, açtığı rençberler kalır.', evet: 'Başlat' })
        : await sor('Kart silinsin mi?', { metin: `“${i.ad}” panelden kalkar, konuşması sunucuda kalır.${i.durum === 'calisiyor' ? ' İş şu an çalışıyor, durdurulacak.' : ''}`, evet: 'Sil', tehlikeli: true });
      if (!onay) return;
      await api('/api/sil', { id: i.id });
      silineniUnut(i.id);
    });
  }
  const gAc = h.closest('[data-grup-ac]');
  if (gAc && !String(getSelection())) return grupDurumu(gAc.dataset.grupAc, false);
  if (d.grupKapat) return grupDurumu(d.grupKapat, true);
  if (d.grupHab) return dene(() => api('/api/grup/haberlesme', { id: d.grupHab, acik: !!d.acik }));
  if (d.dosyaYanit) { h.closest('.r').querySelectorAll('button').forEach((b) => (b.disabled = true)); return dene(() => api('/api/grup/dosya-yanit', { grup: d.grup, istek: d.dosyaYanit, onay: !!d.onay })); }
  if (d.grupEkle) return bolAc('ekle', d.grupEkle);
  if (d.denetim) return denetimAc({ id: d.denetim });
  if (d.denetimGrup) return denetimAc({ grup: d.denetimGrup });
  if (d.denetleGrup) return dene(async () => { await api('/api/hakem/denetle', { grup: d.denetleGrup }); bildir('Grup hakemi işin tamamını denetliyor.'); });
  if (d.hakemGrup) return hakemAc(null, d.hakemGrup);
  if (h.id === 'dnKapat') return pencereKapat($('#denetimPen'));
  if (d.hakem) return hakemAc(d.hakem);
  const bosYer = h.closest('.hk-bos');
  if (bosYer) return hakemAc(bosYer.dataset.hakem, bosYer.dataset.hakemGrup);
  if (d.denetle) return dene(async () => { await api('/api/hakem/denetle', { id: d.denetle }); bildir('Hakem işi denetliyor.'); });
  if (d.bol) return bolAc('bol', d.bol);
  if (d.grupBirlestir) {
    const u = grupUyeleri(grupBul(d.grupBirlestir));
    return dene(async () => {
      if (await sor('Rençberler birleştirilsin mi?', { metin: `${u[0].isim} işin tamamını devralır. ${u.slice(1).map((i) => i.isim).join(', ')} son durumunu ona bırakıp arşive gider.`, evet: 'Birleştir' })) await api('/api/grup/birlestir', { id: d.grupBirlestir });
    });
  }
  if (d.parcaSil) { parcalariOku(); bolme.parcalar.splice(+d.parcaSil, 1); return parcalariCiz(); }
  if (h.id === 'bEkle') { parcalariOku(); bolme.parcalar.push(bolme.bos()); parcalariCiz(); return $('#bParcalar .pr:last-child input').focus(); }
  if (h.id === 'bIptal') return pencereKapat($('#bolPen'));
  if (d.toplu) return dene(() => topluYap(d.toplu));
  if (h.id === 'secimKaldir') { secili.clear(); return hepsiniCiz(); }
  if (d.durdur) return dene(() => api('/api/durdur', { id: d.durdur }));
  if (d.bitir) {
    const acik = veri.isler.find((i) => i.id === d.bitir).adimlar.filter((a) => !a.bitti);
    return dene(async () => {
      if (acik.length && !(await sor('Yine de bitirilsin mi?', { metin: `Bu işin ${acik.length} adımı yapılmadı:`, liste: acik.map((a) => [a.ad]), evet: 'Bitir' }))) return;
      await api('/api/bitir', { id: d.bitir });
    });
  }
  if (h.id === 'webAc') { webAcik = !webAcik; return hepsiniCiz(); }
  if (h.id === 'arsiv') { arsivAcik = !arsivAcik; return hepsiniCiz(); }
  if (d.ertele) {
    const i = veri.isler.find((x) => x.id === d.ertele);
    return dene(async () => {
      const zaman = await ertelemeSor([i]);
      if (!zaman) return;
      await api('/api/ertele', { id: i.id, zaman });
      if (acikIs === i.id) isAc(null);
      bildir(`“${i.ad}” ${i.ertele ? 'yeniden zamanlandı' : 'ertelendi'}, dönüş: ${donusYaz(zaman)}.`);
    });
  }
  if (d.ertelemeUzat) {
    const i = veri.isler.find((x) => x.id === d.ertelemeUzat);
    const zaman = IsGunu.ertesiIsGunu(new Date(i.ertele), veri.parametre).getTime();
    return dene(async () => { await api('/api/ertele', { id: i.id, zaman }); bildir(`“${i.ad}” yeniden zamanlandı, dönüş: ${donusYaz(zaman)}.`); });
  }
  if (d.ertelemeBitir) return dene(() => api('/api/ertele', { id: d.ertelemeBitir }));
  if (h.id === 'pIptal') return pencereKapat($('#ayarPen'));
  if (d.tatilSil) { ekTatil = ekTatil.filter((t) => t !== d.tatilSil); return tatilleriCiz(); }
  if (h.id === 'pEkle') { const t = $('#pYeni').value; if (t && !ekTatil.includes(t)) ekTatil.push(t); $('#pYeni').value = ''; return tatilleriCiz(); }
  if (d.sessiz) {
    const i = veri.isler.find((x) => x.id === d.sessiz);
    return dene(async () => {
      await api('/api/sessiz', { id: i.id, ac: !i.sessiz });
      bildir(i.sessiz ? `“${i.ad}” yeniden bildirim gönderecek.` : `“${i.ad}” sessize alındı. Cevap yazınca bildirimler yeniden açılır.`);
    });
  }
  if (d.arsiv) {
    const i = veri.isler.find((x) => x.id === d.arsiv);
    return dene(async () => {
      await api('/api/arsiv', { id: i.id, ac: !i.arsiv });
      secili.delete(i.id);
      bildir(i.arsiv ? `“${i.ad}” arşivden çıkarıldı.` : `“${i.ad}” arşivlendi.`);
    });
  }
  if (h.id === 'gecmis') { gecmisAcik = !gecmisAcik; return hepsiniCiz(); }
  if (h.id === 'dKapat') return isAc(null);
  if (h.id === 'dTam') return tamEkranYap(!tamEkran);
  if (h.id === 'dPin') {
    pinli = !pinli;
    try { localStorage.setItem('panelPin', pinli ? '1' : '0'); } catch {}
    panelYerlestir();
    return dene(detayCiz);
  }
  if (d.akis) return akisAc(d.akis);
  if (d.telefon) {
    const dg = h.closest('button');
    dg.disabled = true;
    (dg.querySelector('span') || dg).textContent = d.tac ? 'Açılıyor…' : 'Alınıyor…';
    return dene(async () => {
      try { await api('/api/telefon', { id: d.telefon, ac: !!d.tac }); }
      finally { delete $('#dArac').dataset.html; hepsiniCiz(); }
      bildir(d.tac ? 'İş claude.ai/code ve Claude mobil uygulamasında görünüyor.' : 'İş panele alındı.');
    });
  }
  if (d.ad) {
    const eski = veri.isler.find((i) => i.id === d.ad).ad;
    return dene(async () => {
      const ad = await sorMetin('Kartın adı', eski);
      if (ad && ad !== eski) await api('/api/ad', { id: d.ad, ad });
    });
  }
  if (h.id === 'aKapat' || h.id === 'akis') return pencereKapat($('#akis'));
  if (h.id === 'yeni') return yeniAc();
  if (h.id === 'yIptal') return pencereKapat($('#yeniIs'));
  if (h.closest('input,form')) return;
  const k = h.closest('[data-ac]');
  if (String(getSelection())) return;
  if (k) return isAc(k.dataset.ac);
  // Panelin dışında boş bir yere tıklamak onu kapatır; alttaki komut alanı kapatmaz.
  if (acikIs && !sabitMi() && h.isConnected && !h.closest('#detay, footer, dialog, button, a, .hab, .swal2-container, #bildirim, #kopuk')) isAc(null);
});

// ---------- sürükle bırak ----------
document.addEventListener('dragstart', (o) => {
  const k = o.target.closest?.('article[draggable]');
  if (!k || o.target !== k) return;
  suruklenen = k;
  o.dataTransfer.effectAllowed = 'move';
  o.dataTransfer.setData('text/plain', '');
  setTimeout(() => k.classList.add('surukle'));
});
document.addEventListener('dragover', (o) => {
  const bolum = suruklenen?.parentElement;
  if (!bolum?.contains(o.target)) return;
  o.preventDefault();
  const k = [...bolum.children].find((c) => c.contains(o.target));
  // Kayan kart imlecin altından geçerken sıra geri dönmesin.
  if (!k || k === suruklenen || window.gsap?.isTweening(k)) return;
  const yerler = kartYerleri(bolum);
  const kartlar = [...bolum.children];
  kartlar.indexOf(suruklenen) < kartlar.indexOf(k) ? k.after(suruklenen) : k.before(suruklenen);
  kartlariKaydir(bolum, yerler, suruklenen);
});
document.addEventListener('drop', (o) => {
  if (!suruklenen?.parentElement.contains(o.target)) return;
  o.preventDefault();
  const sonraki = suruklenen.nextElementSibling;
  const komsu = sonraki || suruklenen.previousElementSibling;
  if (!komsu) return;
  const id = suruklenen.dataset.ac;
  const l = veri.isler;
  const [is] = l.splice(l.findIndex((i) => i.id === id), 1);
  const komsuId = komsu.dataset.ac || komsu.dataset.komsu;
  l.splice(l.findIndex((i) => i.id === komsuId) + (sonraki ? 0 : 1), 0, is);
  dene(() => api('/api/sirala', { id, komsu: komsuId, sonra: !sonraki }));
});
document.addEventListener('dragend', () => {
  if (!suruklenen) return;
  suruklenen = null;
  delete $('#isler').dataset.html; // vazgeçildiyse eski sıra geri çizilsin
  hepsiniCiz();
});

document.addEventListener('change', (o) => {
  const id = o.target.dataset.sec;
  if (!id) return;
  o.target.checked ? secili.add(id) : secili.delete(id);
  hedef = 'oto';
  hepsiniCiz();
});

document.addEventListener('submit', (o) => {
  o.preventDefault();
  const f = o.target;
  if (f.dataset.form) {
    const metin = f.metin.value.trim();
    const id = f.dataset.form;
    if (!metin && !ekVar('k-' + id)) return;
    f.metin.value = '';
    taslakYaz(f.metin.dataset.key, '');
    f.metin.blur();
    ekleriTopla('k-' + id).then((ekler) => api('/api/mesaj', { idler: [id], metin, ekler })).then(() => ekBosalt('k-' + id)).catch((e) => {
      bildir(e.message);
      const g = $(`[data-key="k-${id}"]`);
      taslakYaz('k-' + id, metin); // gönderilemeyen metin kaybolmasın
      if (g) g.value = metin;
    });
  } else if (f.dataset.grupForm) {
    const metin = f.metin.value.trim();
    const id = f.dataset.grupForm;
    if (metin) dene(async () => {
      await api('/api/grup/yaz', { id, metin });
      taslakYaz('g-' + id, '');
      const a = $(`[data-key="g-${id}"]`);
      if (a) a.value = '';
    });
  } else if (f.id === 'bForm') {
    parcalariOku();
    const { tur, id, parcalar } = bolme;
    const dg = f.querySelector('.pri');
    dg.disabled = true;
    dene(async () => {
      try { await api(tur === 'bol' ? '/api/bol' : '/api/grup/ekle', { id, parcalar, haberlesme: $('#bHab input').checked }); }
      finally { dg.disabled = false; }
      pencereKapat($('#bolPen'));
      if (tur === 'bol') isAc(null);
      bildir(tur === 'bol' ? `İş ${parcalar.length} rençbere bölündü.` : 'Rençber eklendi.');
    });
  } else if (f.id === 'toplu') {
    const metin = f.metin.value.trim();
    if (!metin && !ekVar('toplu')) return;
    if (orkeMi())
      return dene(async () => {
        await api('/api/orkestra', { metin, ekler: await ekleriTopla('toplu') });
        ekBosalt('toplu');
        f.metin.value = '';
        taslakYaz('toplu', '');
        hedef = 'oto';
        hepsiniCiz();
      });
    const l = hedefIsler();
    if (hedef === 'yeni') { if (ekVar('toplu')) { ekli.yeni = ekli.toplu; delete ekli.toplu; } yeniAc(metin); f.metin.value = ''; taslakYaz('toplu', ''); hedef = 'oto'; return hepsiniCiz(); }
    if (!l.length) return bildir('Gönderilecek açık iş yok.');
    dene(async () => {
      if (l.length > 1 && !(await sor(`Komut ${l.length} işe gönderilsin mi?`, { liste: l.map((i) => [i.ad, i.isim]), evet: 'Gönder' }))) return;
      await api('/api/mesaj', { idler: l.map((i) => i.id), metin, ekler: await ekleriTopla('toplu') });
      ekBosalt('toplu');
      f.metin.value = '';
      taslakYaz('toplu', '');
      secili.clear();
      hedef = 'oto'; // sonraki komut yanlışlıkla herkese gitmesin
      hepsiniCiz();
      bildir(`Komut ${l.length} işe gönderildi.`);
    });
  } else if (f.id === 'dForm') {
    const metin = $('#dMetin').value.trim();
    const id = acikIs;
    if (metin || ekVar('d-' + id)) dene(async () => {
      await api('/api/mesaj', { idler: [id], metin, ekler: await ekleriTopla('d-' + id) });
      ekBosalt('d-' + id);
      taslakYaz('d-' + id, '');
      if (acikIs === id) $('#dMetin').value = '';
    });
  } else if (f.id === 'yForm') {
    dene(async () => {
      const { id } = await api('/api/yeni', { ad: f.ad.value, hesap: f.hesap.value, ...(f.klasor.value === OTO ? { klasorOto: true } : { klasor: f.klasor.value }), model: f.model.value, caba: f.caba.value, metin: f.metin.value, kaynak: f.dataset.kaynak, ekler: await ekleriTopla('yeni') });
      ekBosalt('yeni');
      pencereKapat($('#yeniIs'));
      f.reset();
      isAc(id);
    });
  }
});

let aramaSayaci;
$('#ara').addEventListener('input', () => { clearTimeout(aramaSayaci); aramaSayaci = setTimeout(() => dene(aramaYap), 60); });

// Enter gönderir, Shift+Enter yeni satır açar (kart ve konuşma ekranı).
document.addEventListener('keydown', (o) => {
  if (!o.target.matches?.('#dMetin, .yaz textarea')) return;
  if (o.key === 'Enter' && !o.shiftKey && !o.isComposing) { o.preventDefault(); o.target.form.requestSubmit(); }
  if (o.key === 'Escape' && o.target.id !== 'dMetin') { o.stopImmediatePropagation(); o.target.blur(); }
});
// Gönder'e basarken yazı alanı odağını kaybedip küçülmesin.
document.addEventListener('mousedown', (o) => { if (o.target.closest('.yaz button')) o.preventDefault(); });
$('#akis').addEventListener('close', () => (akisIs = null));
document.querySelectorAll('dialog').forEach((p) => p.addEventListener('cancel', (o) => { o.preventDefault(); pencereKapat(p); })); // Esc
// Cevap alanı kartın metnini örter; neye cevap verildiği yazmaya başlayana kadar alanın içinde durur.
const soruyuGoster = (o) => {
  if (!o.target.matches?.('.yaz textarea')) return;
  if (!ciziliyor) bakildi(o.target.dataset.key.slice(2));
  const i = veri.isler.find((x) => 'k-' + x.id === o.target.dataset.key);
  o.target.placeholder = o.type === 'focusin' && i?.ozet ? `${i.ozet}\n\nCevabını yaz…` : bosYazi(o.target.dataset.key);
};
document.addEventListener('focusin', soruyuGoster);
document.addEventListener('focusout', soruyuGoster);
// Cevap alanı karttaki küçük yerinden büyür, çıkınca aynı yere daralır. Yarıda dönülürse bulunduğu yerden sürer.
const alanYeri = (y) => {
  const s = getComputedStyle(y);
  return Object.fromEntries(['left', 'right', 'bottom', 'height', 'padding', 'borderTopColor', 'borderRadius'].map((k) => [k, s[k]]));
};
function kucukYeri(y) {
  const c = y.closest('.c');
  y.classList.add('olc');
  const s = { left: y.offsetLeft, right: c.clientWidth - y.offsetLeft - y.offsetWidth, bottom: c.clientHeight - y.offsetTop - y.offsetHeight, height: y.offsetHeight };
  y.classList.remove('olc');
  return { ...s, padding: '0px 0px 0px 0px', borderTopColor: 'rgba(221,220,214,0)', borderRadius: '8px 8px 8px 8px' };
}
function alaniOynat(y, ac) {
  if (!window.gsap) return;
  const suruyor = gsap.isTweening(y);
  if (!ac) y.classList.add('kapan');
  const simdi = alanYeri(y);
  gsap.killTweensOf(y);
  gsap.set(y, { clearProps: 'all' });
  if (ac) y.classList.remove('kapan');
  const bitir = () => { y.classList.remove('kapan'); gsap.set(y, { clearProps: 'all' }); };
  if (!hareketVar()) return bitir();
  oyna(y, ac && !suruyor ? kucukYeri(y) : simdi, { ...(ac ? alanYeri(y) : kucukYeri(y)), duration: 0.25, clearProps: '', onComplete: bitir });
}
document.addEventListener('focusin', (o) => { if (!ciziliyor && o.target.matches('.yaz textarea') && !o.target.closest('.dinler')) alaniOynat(o.target.parentElement, true); });
document.addEventListener('focusout', (o) => { if (o.target.matches('.yaz textarea') && o.target.isConnected && !o.target.closest('.dinler')) alaniOynat(o.target.parentElement, false); });
document.addEventListener('keydown', (o) => { if (o.key === 'Escape' && acikIs && !$('dialog[open], .swal2-container, #menuPen:popover-open, #kotaPen:popover-open')) tamEkran && innerWidth > 700 ? tamEkranYap(false) : isAc(null); });

const MODEL_AD = { '': 'Varsayılan', opus: 'Opus', sonnet: 'Sonnet', haiku: 'Haiku', fable: 'Fable (ek kredi isteyebilir)' };
const CABA_AD = { '': 'Varsayılan', low: 'Düşük', medium: 'Orta', high: 'Yüksek', xhigh: 'Çok yüksek', max: 'En yüksek' };
const secenekler = (l, secili = '') => Object.entries(l).map(([k, ad]) => `<option value="${esc(k)}" ${k === secili ? 'selected' : ''}>${esc(ad)}</option>`).join('');
const aracHesap = (arac, ad) => (arac === ad ? ad : `${arac} · ${ad}`); // hesabın adı da “Codex” olabilir
const hesapBul = (id) => veri.hesaplar.find((h) => h.id === id);
const modelListesi = (hesap) => (hesapBul(hesap)?.modeller ? { '': hesapBul(hesap).api ? `Varsayılan (${hesapBul(hesap).api.secili[0].ad})` : 'Varsayılan', ...hesapBul(hesap).modeller } : MODEL_AD);
// claude-opus-5-5 -> Opus 5.5; Codex modellerinin adı hesaptan gelir
const modelAdi = (m) => veri.hesaplar.find((h) => h.modeller?.[m])?.modeller[m] || (m || '').replace(/^claude-/, '').replace(/-\d{8}$/, '').replace(/\[.*$/, '').replace(/^([a-z]+)-(\d+)(?:-(\d+))?.*$/, (_, ad, a, b) => ad[0].toUpperCase() + ad.slice(1) + ' ' + a + (b ? '.' + b : ''));
$('#yCaba').innerHTML = secenekler(CABA_AD);
const OTO = '*otomatik'; // “*” klasör adında olamaz
let esKodu = ''; // ev makinesini eşleme kodu
function hesaplariCiz() {
  const secilen = $('#yForm').hesap?.value;
  const alt = (h) => {
    if (h.api) return esc(h.api.secili.length > 1 ? `${h.api.secili.length} model` : h.api.secili[0].ad);
    if (!h.uzak) return h.giris ? 'Giriş yapılmış' : 'Giriş yapılmamış';
    if (h.giris) return 'Bağlı';
    if (esKodu) return `Kod: <b class="kod">${esKodu}</b> · 10 dakika geçerli`;
    return `${h.eslendi ? 'Bağlı değil' : 'Eşlenmemiş'} · <button type="button" class="bag" id="esKod">Eşleme kodu al</button>`;
  };
  ciz(
    $('#yHesap'),
    veri.hesaplar
      .map((h) => `<label class="hs ${h.giris ? '' : 'kapali'}"><input type="radio" name="hesap" value="${h.id}" required ${h.giris ? '' : 'disabled'} ${h.id === secilen && h.giris ? 'checked' : ''}>${logo(h.model)}<span><b>${esc(aracHesap(h.arac, h.ad))}</b><small>${alt(h)}</small></span></label>`)
      .join('') +
      // Codex hesabı tanımlı değilse yalnız görseldir, seçilemez.
      (veri.hesaplar.some((h) => h.model === 'codex') ? '' : `<label class="hs kapali"><input type="radio" disabled>${logo('codex')}<b>Codex</b></label>`) +
      (apiBaglantilari().length ? '' : `<button type="button" class="hs" id="yApi">${logo('openrouter')}<span><b>API bağlantısı ekle</b><small>OpenRouter ya da başka API</small></span></button>`)
  );
}
function modelleriCiz() {
  const l = modelListesi($('#yForm').hesap?.value);
  $('#yModel').innerHTML = secenekler(l, $('#yModel').value in l ? $('#yModel').value : '');
}
// Klasörler seçilen ajanın makinesinden gelir.
async function klasorleriCiz() {
  const hesap = $('#yForm').hesap?.value || veri.hesaplar[0]?.id;
  const { ana, liste } = await api('/api/klasorler?hesap=' + hesap);
  if (($('#yForm').hesap?.value || veri.hesaplar[0]?.id) !== hesap) return; // bu arada başka ajan seçildi
  $('#yKlasor').innerHTML = `<option value="">${esc(ana)} (ana klasör)</option><option value="${OTO}">Otomatik: rençber bulsun, yoksa oluştursun</option>` + liste.map((k) => `<option value="${esc(k.yol)}">${esc(k.ad)}</option>`).join('');
}
$('#yHesap').addEventListener('change', () => { modelleriCiz(); dene(klasorleriCiz); });
$('#dModel').addEventListener('change', (o) => dene(async () => {
  const { model, is } = o.target.dataset;
  const calisiyor = veri.isler.find((i) => i.id === is)?.durum === 'calisiyor';
  try { await api('/api/model', { id: is, [model]: o.target.value }); }
  catch (e) { delete $('#dModel').dataset.html; detayCiz(); throw e; }
  bildir(calisiyor ? 'Seçildi. Rençber şu anki turu bitirince, sonraki mesajından itibaren geçerli.' : 'Seçildi, sonraki mesajından itibaren geçerli.');
}));
$('#yHesap').addEventListener('click', (o) => {
  if (o.target.closest('#yApi')) return apiAc();
  if (o.target.id !== 'esKod') return;
  o.preventDefault();
  dene(async () => { esKodu = (await api('/api/uzak/kod', {})).kod; hesaplariCiz(); });
});
function yeniAc(metin) {
  dene(async () => {
    esKodu = '';
    hesaplariCiz();
    modelleriCiz();
    await klasorleriCiz();
    if (metin) $('#yForm').metin.value = metin;
    $('#yForm').dataset.kaynak = metin ? 'komut' : 'form';
    pencereAc($('#yeniIs'));
  });
}

// ---------- uygulama ve bildirim ----------
// Bildirim aboneliği cihaza aittir; sunucuya her açılışta yeniden bildirilir, böylece yeniden girişten sonra da sürer.
let kurulum = null; // tarayıcının "uygulamayı yükle" teklifi
addEventListener('beforeinstallprompt', (o) => { o.preventDefault(); kurulum = o; $('#yukle').hidden = false; });
addEventListener('appinstalled', () => ($('#yukle').hidden = true));
$('#yukle').addEventListener('click', async () => {
  $('#yukle').hidden = true;
  await kurulum?.prompt();
  kurulum = null;
});
function zilCiz(acik) {
  const z = $('#zil');
  z.innerHTML = menuYazisi(acik ? 'zil' : 'sessiz', acik ? 'Bildirimleri kapat' : 'Bildirimleri aç', acik ? 'bu cihazda açık' : 'bu cihazda kapalı');
  z.hidden = false;
}
async function uygulamaKur() {
  if (!navigator.serviceWorker) return;
  navigator.serviceWorker.addEventListener('message', (o) => { if (veri?.isler.some((i) => i.id === o.data.isAc)) isAc(o.data.isAc); });
  await navigator.serviceWorker.register('/sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  if (!pushManager || !window.Notification) return;
  const abonelik = await pushManager.getSubscription();
  if (abonelik) await api('/api/bildirim', { adres: abonelik.endpoint });
  zilCiz(!!abonelik);
  $('#zil').addEventListener('click', () => dene(async () => {
    const z = $('#zil');
    z.disabled = true;
    try {
      const eski = await pushManager.getSubscription();
      if (eski) {
        await api('/api/bildirim-kapat', { adres: eski.endpoint });
        await eski.unsubscribe();
        zilCiz(false);
        return bildir('Bu cihazda bildirimler kapatıldı.');
      }
      if ((await Notification.requestPermission()) !== 'granted') throw new Error('Bildirim izni verilmedi. Tarayıcının site ayarlarından izin verebilirsin.');
      bildir('Bildirimler açılıyor…');
      const { anahtar } = await api('/api/bildirim');
      const yeni = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: anahtar }).catch(() => { throw new Error('Bu cihazda bildirim açılamadı.'); });
      await api('/api/bildirim', { adres: yeni.endpoint, deneme: true });
      zilCiz(true);
      bildir('Bildirimler açıldı, bir deneme bildirimi geliyor.');
    } finally { z.disabled = false; }
  }));
}
uygulamaKur().catch((e) => console.warn('Uygulama kısmı kurulamadı:', e.message));

// ---------- canlı bağlantı ----------
async function basla() {
  let kayitli;
  try { kayitli = await api('/api/oturum'); } catch { return setTimeout(basla, 3000); }
  taslak = kayitli.taslak || {};
  Object.assign(ekli, kayitli.ekler);
  secili = new Set(kayitli.secili);
  hedef = kayitli.hedef || 'oto';
  gecmisAcik = !!kayitli.gecmisAcik;
  arsivAcik = !!kayitli.arsivAcik;
  $('#ara').value = kayitli.ara || '';
  $('#toplu').metin.value = taslak.toplu || '';

  const kanal = new EventSource('/api/canli');
  let koptu = 0;
  kanal.onopen = () => {
    $('#kopuk').hidden = true;
    if (koptu) gunluk('baglanti', 'Bağlantı kopup geri geldi', '', Date.now() - koptu);
    koptu = 0;
  };
  kanal.onerror = () => {
    koptu ||= Date.now();
    $('#kopuk').hidden = false;
    // Sunucu bağlantıyı reddettiyse tarayıcı yeniden denemez; sayfa yenilenince gerekirse giriş ekranı gelir.
    if (kanal.readyState === EventSource.CLOSED) setTimeout(() => location.reload(), 1000);
  };
  kanal.onmessage = (o) => {
    veri = JSON.parse(o.data);
    secili = new Set([...secili].filter((id) => veri.isler.some((i) => i.id === id)));
    if (sonOturum === null) {
      // Bildirimden (?is=…) ya da uygulama kısayolundan (?yeni=1) açılmış olabilir.
      const p = new URLSearchParams(location.search);
      const acilacak = p.get('is') || kayitli.acikIs;
      if (location.search) history.replaceState(null, '', '/');
      if (veri.isler.some((i) => i.id === acilacak)) isAc(acilacak);
      if (p.has('yeni')) yeniAc();
      sonOturum = oturumMetni();
      gunluk('acilis', 'Panel açıldı');
    }
    hepsiniCiz();
    if ($('#ara').value.trim()) dene(aramaYap);
  };
}
basla();
setInterval(hepsiniCiz, 60000); // "x dk önce" yazıları

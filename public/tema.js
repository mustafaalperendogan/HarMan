// Açık/koyu görünüm. Sayfa çizilmeden önce çalışır; seçim yapılmadıysa cihazın ayarına uyar. Seçim cihaza özel.
(() => {
  const sistem = matchMedia('(prefers-color-scheme: dark)');
  const oku = () => { try { return localStorage.getItem('tema'); } catch { return null; } };
  const uygula = () => {
    const secim = oku();
    const tema = ['acik', 'koyu'].includes(secim) ? secim : sistem.matches ? 'koyu' : 'acik';
    document.documentElement.dataset.tema = tema;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', tema === 'koyu' ? '#17161a' : '#f4f3ef');
    dispatchEvent(new Event('tema'));
  };
  window.temaDegistir = () => {
    try { localStorage.setItem('tema', document.documentElement.dataset.tema === 'koyu' ? 'acik' : 'koyu'); } catch {}
    uygula();
  };
  sistem.addEventListener('change', uygula);
  addEventListener('storage', (o) => o.key === 'tema' && uygula());
  uygula();
})();

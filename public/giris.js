const form = document.querySelector('#giris');
const hata = document.querySelector('#hata');
form.addEventListener('submit', async (o) => {
  o.preventDefault();
  const dugme = form.querySelector('button');
  hata.hidden = true;
  dugme.disabled = true;
  dugme.textContent = 'Kontrol ediliyor…';
  let mesaj = 'Panele ulaşılamadı.';
  try {
    const y = await fetch('/api/giris', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kullanici: form.kullanici.value, sifre: form.sifre.value, hatirla: form.hatirla.checked }),
    });
    if (y.ok) return location.reload();
    mesaj = (await y.json()).hata;
  } catch {}
  hata.textContent = mesaj;
  hata.hidden = false;
  dugme.disabled = false;
  dugme.textContent = 'Giriş yap';
  form.sifre.value = '';
  form.sifre.focus();
});

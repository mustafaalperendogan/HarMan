# Kendi giriş doğrulaman

HarMan kullanıcıları varsayılan olarak bu makinede tutar (`node kullanici.js <ad>`). Şirket dizini, LDAP ya da SSO kullanmak istersen kendi doğrulama dosyanı yazıp `~/.harman/ayar.json` içinde göster:

```json
{ "dogrulama": "~/.harman/dogrulama.js" }
```

Dosya şu yapıda olur:

```js
module.exports = ({ gunluk, hata }) => ({
  // Kullanıcı girebiliyorsa sabit bir metin, giremiyorsa null. Değişirse eski girişler geçersiz olur.
  surum: (ad) => (['ayse'].includes(ad) ? 'dizin' : null),
  // Şifre doğruysa true. Servise ulaşılamazsa: throw hata(503, 'Şu an doğrulama yapılamıyor.')
  async dogrula(ad, sifre) { return false; },
  // İsteğe bağlı: hesap hâlâ açık mı? “Beni hatırla” girişlerinde panel açılırken sorulur.
  async acikMi(ad) { return true; },
});
```

- `surum` null dönen kullanıcı için `dogrula` çağrılmaz.
- Şifreyi saklama, günlüğe ya da ekrana yazma.
- `gunluk('ad', { … })` olay günlüğüne satır ekler.
- Dosya panelle aynı yetkiyle çalışır; yalnız kendi yazdığın kodu kullan.

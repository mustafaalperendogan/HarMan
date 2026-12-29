# Güvenlik

## Bilmen gereken

- Ajanlar `bypassPermissions` ile çalışır: komut çalıştırırken, dosya değiştirirken izin sormaz. **Panele erişen kişi, paneli çalıştıran kullanıcının yetkilerine sahip olur.**
- Asıl sınır işletim sistemidir. Paneli yönetici olmayan ayrı bir kullanıcıyla çalıştır, önemli klasörleri ona kapat. `klasor` ayarı yalnız işin nerede başlayacağını belirler.
- Panel `127.0.0.1` dinler. Doğrudan internete açma; VPN ya da Tailscale gibi özel bir ağ kullan. Cloudflare Tunnel kullanacaksan önüne mutlaka Cloudflare Access koy ([docs/CLOUDFLARE.md](docs/CLOUDFLARE.md)).
- Ajanın okuduğu dosya, sayfa ya da e-posta içinde kötü niyetli talimat olabilir.
- Rençberlerin mesajlarının onay sayılmaması bir talimattır, teknik engel değildir.

## Panelin yaptığı

- Şifre `scrypt` özetiyle saklanır; dakikada en fazla 5 giriş denemesi kabul edilir (tünelden gelenlerde ziyaretçi başına). Şifre değişince eski girişler geçersiz olur.
- Yalnız tanımlı adreslerden ve panelin kendi sayfasından gelen istekler kabul edilir.
- Bildirim servislerine işin adı ya da içeriği gitmez.
- Olay günlüğüne mesaj metni ve şifre yazılmaz.
- `~/.harman` içindeki konuşmalar şifrelenmeden durur.

## Açık bildirme

Güvenlik açığını herkese açık konu olarak yazma. GitHub'da **Security › Report a vulnerability** ile özel olarak bildir.

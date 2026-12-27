# Uzak makine bağlama

Başka bir makinedeki Claude Code panele bağlanıp işlere katılabilir. **Bağlantıyı o makine kurar**; ona dışarıdan bağlantı açılmaz, panelde oraya giden anahtar durmaz.

> Panel şu an tek uzak makineyi destekler. Yeni bir makine eşlenirse öncekinin bağlantısı kopar.

## Gerekenler

- Panele HTTPS ile ulaşabilmesi (`disAdres` ayarlı olmalı)
- Node.js 22 veya üstü, kendi hesabıyla giriş yapılmış Claude Code
- Yönetici olmayan ayrı bir kullanıcı. Ajan izin sormadan çalışır; o kullanıcının ulaştığı her yere ulaşır.

## Kurulum

1. O kullanıcının klasöründe `baglanti` adında bir klasör aç ve depodan üç dosyayı kopyala: `public/ev-baglanti.js`, `panel-mcp.js`, `grup-mcp.js`. Paneldekiyle aynı sürüm olmalı.
2. Aynı klasöre `ayar.json` yaz. `kokler` içindeki klasörler var olmalı:

   ```json
   {
     "panel": "https://panel.ornek.ts.net",
     "claude": "/home/ajan/.local/bin/claude",
     "kokler": ["/home/ajan/isler"],
     "enFazla": 3
   }
   ```

   Windows'ta yollar `C:\\Users\\ajan\\.local\\bin\\claude.exe` biçimindedir.
3. Panelde **+ Yeni iş › Claude Code · Ev › Eşleme kodu al**. Kod 10 dakika geçerli ve tek kullanımlıktır.
4. `node ev-baglanti.js esles KOD` çalıştır. Oluşan `anahtar.txt` dosyasını başkasına verme.
5. `node ev-baglanti.js` ile başlat. `baglanti.log` içinde “Panele bağlandı” görünmeli.

Kendiliğinden başlatmak için Linux'ta systemd servisi, Windows'ta Görev Zamanlayıcı kullan (süre sınırını kaldır, hata olursa yeniden başlat, ikinci kopyayı engelle).

## Sorun giderme

| Belirti | Anlamı |
|---|---|
| `Claude girişi görünmüyor` | Programı çalıştıran kullanıcı Claude'a giriş yapmamış |
| `Panel anahtarı kabul etmedi` | Eşleme geçersiz, yeniden eşle |
| `Bağlantı yok: ENOTFOUND` | Panel adı çözülmüyor; VPN bağlantısına bak |
| `Klasör izinli değil` | Klasör `kokler` listesinde yok |

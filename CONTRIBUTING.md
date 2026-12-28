# Katkı

## Dallar

- `main`: kullanıma hazır sürüm. Doğrudan değiştirilmez.
- `develop`: yeni değişikliklerin toplandığı dal. Öneriler buraya açılır.

## Nasıl

1. Depoyu kendi hesabına kopyala (Fork).
2. `develop` dalından tek işlik bir dal aç: `git switch -c feature/short-name origin/develop`
   - Dal adı İngilizce, küçük harfli ve tirelidir, ör. `feature/mute-notifications`
   - `feature/` yeni özellik, `bugfix/` hata düzeltme, `docs/` belge, `chore/` bakım
   - `hotfix/` yalnız yayındaki acil hata içindir; `main` dalından açılır, oraya önerilir
3. Değiştir, davranış değiştiyse test ekle, `npm test` çalıştır. Commit başlığı `feat:`, `fix:`, `docs:`, `test:`, `refactor:` ya da `chore:` ile başlar.
4. `develop` dalına değişiklik önerisi (pull request) aç. Neyi neden değiştirdiğini ve nasıl denediğini yaz; ekran değiştiyse görüntü ekle.

Büyük bir değişiklikten önce konu (issue) açıp konuşalım.

## Kod

- Çalışma anında npm bağımlılığı yok; tarayıcı kütüphaneleri `public/` içindedir.
- Adlar, yorumlar ve ekran metinleri Türkçedir.
- Ekranda ajana **rençber**, gruba **rençberbaşı**, orkestratöre **Kâhya** denir. Kodda `ajan`, `grup`, `orkestrator` kalır.
- Renkler `public/index.html` başındaki değişkenlerdedir; yeni renk açık ve koyu görünüme birlikte eklenir.
- Tarayıcının `confirm` ve `prompt` kutuları yerine `sor` ve `sorMetin` kullanılır.
- Panele satır içi betik ya da dış adres eklenmez (CSP engeller).

## Başlıca dosyalar

| Dosya | İş |
|---|---|
| `server.js` | Sunucu, kuyruk, ajan süreçleri |
| `ayar.js`, `kullanici.js`, `giris.js` | Kurulum ayarları, kullanıcılar, giriş |
| `parametre.js`, `public/isgunu.js` | Ekrandaki Ayarlar, iş günü hesabı |
| `panel-mcp.js` | Rençberin durum bildirme, Kâhya'nın rençber açma araçları |
| `grup.js`, `grup-mcp.js` | Bölünen iş ve haberleşme |
| `uzak.js`, `public/ev-baglanti.js` | Uzak makine: panel tarafı ve orada çalışan program |
| `bildirim.js`, `ekler.js`, `kota.js`, `gunluk.js` | Bildirim, dosya, kullanım sınırı, olay günlüğü |
| `public/` | Ekran |

Açık bekleyen işler: OpenRouter ve diğer yapay zekâlar, birden çok uzak makine, macOS denemesi, otomatik yedek.

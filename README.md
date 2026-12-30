# HarMan

Birden çok yapay zekâ ajanını tek ekrandan başlat, izle ve yönet.

*A self-hosted control panel for running and supervising many Claude Code, Codex and API-based (OpenRouter etc.) agents from one screen. The interface and documentation are in Turkish.*

![Ana ekran](docs/ekranlar/ana-ekran.png)

> [!WARNING]
> **Ajanlar komutları izin sormadan çalıştırır** (`bypassPermissions`). Panele giren biri, paneli çalıştıran kullanıcının yapabildiği her şeyi yapabilir. Paneli yetkisiz ayrı bir kullanıcıyla çalıştır, internete doğrudan açma. Ayrıntı: [SECURITY.md](SECURITY.md)

## Neler yapar

- **Kâhya** isteği işlere böler ve her iş için bir **rençber** (ajan) açar.
- Her iş bir kartta görünür: durumu, adımları, o anda ne yaptığı. Karar gereken iş öne çıkar, telefona bildirim gider.
- Bir iş birden çok rençbere bölünebilir; aynı işteki rençberler birbirine yazar.
- Bir işe **hakem** atanabilir: ayrı bir rençber sonucu denetler, puanlar, ciddi hataları düzeltmesi için geri gönderir.
- Uzaktaki bir makine panele bağlanabilir. Makineler arasında dosya yalnız sen onaylayınca geçer.
- Bir kart sessize alınabilir: bildirim göndermez, titremez; cevap yazınca kendiliğinden açılır.
- Bekleyen iş ertesi iş gününe ya da seçtiğin zamana ertelenir, sonradan yeniden zamanlanabilir; süresi dolunca bildirimle geri döner.
- Sağdaki konuşma paneli sabitlenir, sol kenarından sürüklenerek boyutlanır; kartlar kalan alana dizilir.
- Dosya ekleme, dikte, arama, arşiv, toplu komut, kullanım sınırları, açık ve koyu mod, telefona uygulama gibi yükleme.

| İş bölme ve haberleşme | Dosya onayı |
|---|---|
| ![Üç rençber aynı işte](docs/ekranlar/is-bolme.png) | ![Dosya onayı](docs/ekranlar/dosya-onayi.png) |

Görsellerdeki işler uydurmadır.

## Kurulum

Gerekenler: Linux ya da WSL, Node.js 22 veya üstü, kurulu ve giriş yapılmış [Claude Code](https://code.claude.com/docs). npm paketi gerekmez.

```sh
git clone https://github.com/mustafaalperendogan/HarMan.git
cd HarMan
node kullanici.js adin      # panele gireceğin adı ve şifreyi belirler
npm start
```

Sonra <http://localhost:4780> adresini aç.

İşler varsayılan olarak `~/harman-isler` klasöründe çalışır. Kayıtlar, konuşmalar ve ayarlar `~/.harman` klasöründedir; yedeğini kendin almalısın.

### Ayarlar

[ornek/ayar.json](ornek/ayar.json) dosyasını `~/.harman/ayar.json` olarak kopyalayıp düzenle. Dosya yoksa varsayılanlar geçerlidir.

| Alan | Anlamı |
|---|---|
| `klasor` | İşlerin ana klasörü. Panelden yalnız bunun altındaki klasörler seçilir |
| `claude` | `claude` komutunun yolu |
| `port` | Panelin portu; yalnız bu makineden (`127.0.0.1`) erişilir |
| `ayniAnda` | Aynı anda çalışacak en fazla ajan |
| `codex` | `codex` komutunun yolu |
| `hesaplar` | Claude ve Codex hesapları. `configDir` verilirse o hesap `CLAUDE_CONFIG_DIR` (Codex'te `CODEX_HOME`) ile ayrılır |
| `ikiDuzey` | Alt klasörleri de listede görünecek klasörler |
| `disAdres` | Paneli HTTPS ile sunduğun adres, ör. Tailscale adın |
| `dogrulama` | Kendi giriş doğrulaman: [docs/GIRIS.md](docs/GIRIS.md) |

### Codex

[Codex](https://developers.openai.com/codex) kurulu ve giriş yapılmışsa (`codex login`) `hesaplar` içine ekle:

```json
"codex": { "ad": "Codex", "arac": "codex" }
```

Codex de izin sormadan çalışır (`--yolo`). Claude'a tanıttığın MCP bağlantılarını görmez; onları `codex mcp add` ile ayrıca eklersin. Kâhya her zaman Claude hesabında çalışır; “Codex yapsın” dersen işi Codex'e verir. Codex işi telefonda claude.ai üzerinden açılamaz.

### API ile çalışan rençberler

**Menü › Ayarlar › API bağlantıları** sekmesinden OpenRouter ya da OpenAI uyumlu (Chat Completions) başka bir API eklenir. HarMan bu API ile doğrudan konuşur; işi Claude Code ya da Codex yürütmez. Rençber komut çalıştırır, dosya okur ve yazar, kartı ve arkadaşlarını Claude'daki gibi kullanır. Modelin araç çağırabilmesi gerekir; **Bağlantıyı dene** bunu da denetler.

- Kullandıkça ücretlidir. API maliyeti bildiriyorsa (OpenRouter bildirir) işin toplamı konuşma başlığında görünür.
- Anahtar `~/.harman/api-baglantilar.json` dosyasında (`600`) durur; ekrana, günlüğe ve süreç listesine yazılmaz. Rençberler izinsiz çalıştığı için o dosyayı okuyabilir: harcama sınırı olan ayrı bir anahtar kullan.
- İşin içeriği ve klasörlerindeki `AGENTS.md` / `CLAUDE.md` dosyaları API'ye gönderilir.
- Bir turda en çok 200 adım atılır. Uzayan konuşma kendiliğinden özetlenir.

### Hakem

Kartın üstündeki terazi simgesiyle ya da konuşma panelindeki **Hakem ata** ile seçilir; Claude Code, Codex ya da bir API bağlantısı olabilir. İşi yapandan farklı bir araç ya da model seçmek hataları daha iyi yakalar.

- Rençber “bitti” deyince hakem çağrılır: isteği, sonucu ve yapılan işlemleri görür, dosyaları kendisi kontrol eder. Ulaşamadığı veriyi rençberden ister (denetim başına en çok 3 kez), doğrulayamadığını ayrıca yazar.
- Ciddi hata varsa rençbere gider, düzelince yeniden bakılır. Tur sınırı (varsayılan 3) dolunca sana sorulur.
- Hakemli iş ana ekranda kendi çerçevesinde durur; iş bölünmüşse hakem, denetlediği parçanın yanında aynı çerçevededir. **Denetim yazışması** hakemle rençberin yazıştıklarını ayrı pencerede canlı gösterir.
- Bölünmüş işe **grup hakemi** de atanabilir (çerçevenin başlığından). Bütün parçalar bitince işin tamamına bakar: parçalar birlikte isteği karşılıyor mu, aralarında çelişki ya da boşluk var mı? Her ciddi hatayı sorumlu rençbere gönderir. Parçaların kendi hakemleri varsa önce onlar bitirir.
- Hakemin kararı senin onayın sayılmaz. Hatasızlık garantisi vermez.
- Codex hakem salt okunur korumalı alanda çalışır. Claude Code ve API hakemlerinde yazma araçları kapalıdır, komutla değişiklik yapmaması talimata dayanır.
- Uzak makinedeki işlere hakem atanamaz.

### Telefondan ve başka bilgisayardan

Panel yalnız kendi makinesinden açılır. Başka cihazlar için önüne HTTPS veren bir aracı koy. [Tailscale](https://tailscale.com) ile:

```sh
tailscale serve --bg 4780
```

Aldığın adı (`makine.agin.ts.net`) `disAdres` alanına yaz ve paneli yeniden başlat. Bildirimler ve uygulama olarak yükleme için HTTPS gerekir.

Kendiliğinden başlatmak için: [ornek/harman.service](ornek/harman.service). Uzak makine bağlamak için: [docs/UZAK_MAKINE.md](docs/UZAK_MAKINE.md).

## Durum

Proje erken aşamadadır.

| Konu | Durum |
|---|---|
| Linux (WSL 2) | Kullanılıyor |
| macOS | Denenmedi |
| Windows (doğrudan) | Panel denenmedi; uzak makine programı çalıştı |
| Codex | Panelin çalıştığı makinede çalışır; uzak makinede henüz desteklenmiyor |
| API (OpenRouter ve OpenAI uyumlu diğerleri) | Yeni; görsel dosya okuyamaz, uzak makinede desteklenmiyor |
| Birden çok uzak makine | Desteklenmiyor |
| Kullanıcıların işlerini ayırma | Desteklenmiyor; giren herkes bütün işleri görür |

“Telefonda aç” özelliği `systemd` ister.

## Katkı

`develop` dalından yeni bir dal aç ve değişikliğini `develop` dalına öner. Ayrıntı: [CONTRIBUTING.md](CONTRIBUTING.md)

## Lisans

[MIT](LICENSE). Birlikte gelen kütüphaneler ve markalar: [UCUNCU_TARAF.md](UCUNCU_TARAF.md)

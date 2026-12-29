# Cloudflare Tunnel ile açma

Paneli VPN olmadan kendi alan adından açar. **Panele giren kişi bu makinede komut çalıştırabilir.** Bu yüzden önünde Cloudflare Access olmadan yayınlama. Trafik Cloudflare'de çözülüp yeniden şifrelenir; bunu istemiyorsan Tailscale kullan.

Sıra önemlidir:

1. **Access:** Zero Trust'ta `panel.ornek.com` için *self-hosted* uygulama oluştur. *Allow* kuralında yalnız kendi e-postan olsun.
2. **Tünel:** Networking › Tunnels altında tünel oluştur. Token'ı `600` izinli bir dosyaya koy ve panelin çalıştığı makinede başlat:
   ```sh
   cloudflared tunnel run --token-file ~/.cloudflared/token
   ```
3. **Panel:** `~/.harman/ayar.json` içine `"tunelAdres": "panel.ornek.com"` yaz, paneli yeniden başlat.
4. **Yayın:** Tünele *Published application* ekle: `panel.ornek.com` → `http://127.0.0.1:4780`. **Protect with Access** seçeneğini aç; Access'ten geçmeyen istek panele ulaşmaz. *HTTP Host Header* alanını boş bırak.

Dış erişimi kapatmak için `cloudflared`'ı durdur.

# Hafız nasıl sınanır?

Hafız’ın temel testleri, geçici klasörlerde üretilen örnek konuşmalarla çalışır. Kendi sohbet dökümünüzü veya API anahtarınızı sağlamanız gerekmez. Depo klasöründen Node.js 22 veya üstüyle çalıştırın.

```sh
npm test
```

## Belirli bir davranışı kontrol etmek

| Denetim | Komut |
| --- | --- |
| 20 ardışık kısaltma, düzeltmeler, eksik ve yinelenen mesajlar | `node --test hooks/compact-zincir.test.mjs` |
| Yapıştırılan istekler, kısa onaylar, soru kartı yanıtları | `node --test hooks/compact-yanit.test.mjs` |
| Karar arşivi ve şişen özet uyarısı | `node --test hooks/compact-arsiv.test.mjs` |
| Büyük ekler, sıradaki insan mesajları ve son satır düzeltmeleri | `node --test hooks/compact-buyuk.test.mjs` |
| Uzun mesajların ortasındaki karar ve yasaklar | `node --test hooks/compact-orta.test.mjs` |
| Sır maskeleme ve çok büyük kayıt satırları | `node --test hooks/compact-guvence.test.mjs` |
| Kısaltma eşiği, elle kısaltma, etkin araç çalışması | `node --test hooks/compact-kapisi.test.mjs` |
| İş sırası, görev kimlikleri, zaman ve görünür kayıtlar | `node --test hooks/compact-iz.test.mjs` |
| Codex oturum doğrulaması, içerik sınırları ve kurulum | `node --test codex/codex.test.mjs` |
| Çekirdek iyileştirmeler: hızlı maskeleme, ilk hedef çapası, günlük histerezisi | `node --test hooks/compact-iyilestirme.test.mjs` |
| Google Antigravity doğrulama, tekrar ayıklama, 300K uyarı ve kurulum | `node --test antigravity/antigravity.test.mjs` |
| Claude Code kurulumu ve ayarların korunması | `node --test kurulum.test.mjs paket.test.mjs` |

Özel uyarlama gerektiren testler geçici klasörde örnek bir uyarlama oluşturur. Bilgisayarınızdaki özel ayar dosyasını depoya kopyalamayın.

## İsteğe bağlı Claude Code modları

Claude Code kuruluysa her modu ayrı sınayabilirsiniz.

```sh
claude plugin test mod/hafiz-sayac
claude plugin test mod/hafiz-iz
claude plugin test mod/hafiz-defter
claude plugin test mod/hafiz-serit
```

Bu sınamalar modların ürettiği arayüzü ve komut akışını kontrol eder. Görsel denetim için kullandığınız uygulamada da kontrol edin.

## Kurulumdan sonra

1. Kişisel bilgi içermeyen yeni bir deneme konuşması başlatın. “Renk tercihim: turuncu” yazın, ardından “Renk tercihim: mor” diye düzeltin.
2. Uygulama konuşmayı kısalttıktan sonra geçerli rengi sorun. Kullanıcının son seçimi mor olmalıdır.
3. [Kayıt klasöründeki](README.md#gizlilik-ve-saklama) ilgili oturumun `son-mesajlar.md` dosyasını açın. Karar listesini ve mesajların sırasını karşılaştırın. Eski mesajın ham kayıtta görünmesi beklenir.
4. Sorun bildirirken işletim sistemi, Node.js ve uygulama sürümünü, kullandığınız komutu ve yeniden üretebilen yapay örneği yazın. Ham kayıt, ekran görüntüsündeki özel bilgiler ve kişisel ayarları paylaşmayın.

Sonuçlar, kancaların sakladığı ve geri verdiği metni ölçer. Modelin yanıt kalitesi ve kullanılan hizmetin ücretlendirmesi farklı ölçümler gerektirir.

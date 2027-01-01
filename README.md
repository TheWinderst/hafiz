<p align="center"><img src="assets/logo.webp" alt="Hafız" width="420"></p>

# Hafız

**Claude Code, Codex ve Google Antigravity’de uzun konuşmalara kaldığınız yerden devam edin.** Hafız, uygulama konuşmayı kısaltmadan önce son mesajları, kararları ve düzeltmeleri bilgisayarınızda saklar. Kısaltma bittiğinde ilgili kayıtları aynı konuşmaya geri ekler.

[Kurulum](#hızlı-başlangıç) · [Gizlilik](#gizlilik-ve-saklama) · [Sınama](DOGRULAMA.md) · [English guide](README.en.md) · [MIT](LICENSE)

Örneğin bir tasarım için önce “Renk tercihim: mavi”, sonra “Renk tercihim: yeşil” dediniz. Hafız bu iki ifadeyi aynı tercihle ilişkilendirir. Karar listesinde yeşil kalır. Asistanın verdiği sözler ayrı bir bölümde görünür. Serbest anlatımlarda her düzeltmeyi yakalayamayabilir.

## Hızlı başlangıç

[Node.js](https://nodejs.org/) 22 veya üstü ve kullandığınız uygulama yeterli. Windows’ta Claude Code için [Git for Windows](https://gitforwindows.org/) da gerekir. GitHub’da **Code → Download ZIP** ile kaynak kodu indirin. Arşivi açın ve terminalde `package.json` dosyasının bulunduğu klasöre geçin. Kullandığınız uygulamanın satırını izleyin.

| Uygulama | Önizle | Kur veya güncelle | Kaldır |
| --- | --- | --- | --- |
| [Claude Code](#kurulum) | `node install.mjs --kuru` | `node install.mjs` | `node uninstall.mjs` |
| [Codex](#codex-cli-ve-masaüstü) | `node install-codex.mjs --kuru` | `node install-codex.mjs` | `node uninstall-codex.mjs` |
| [Google Antigravity](#google-antigravity-app-cli-ve-ide) | `node install-antigravity.mjs --kuru` | `node install-antigravity.mjs` | `node uninstall-antigravity.mjs` |

`--kuru` hiçbir dosyayı değiştirmez. İkisini de kullanıyorsanız iki kurulumu ayrı çalıştırın. Ek bir paket, hesap veya API anahtarı gerekmez. Uygulamanızın bağlam ayarını değiştirmeniz gerekmez.

**Codex’i yeni kurduysanız** önce bir kez açın. Kurucu, Codex’in kendi ayar klasörünün varlığını kontrol eder. “Codex klasörü bulunamadı” uyarısı alırsanız uygulamayı başlatın ve özel bir `CODEX_HOME` kullanıyorsanız terminalin de aynı klasörü gösterdiğini kontrol edin.

**Deneyin.** Yeni bir deneme sohbetinde bir tercih belirtip daha sonra değiştirin. Uygulama konuşmayı kısalttıktan sonra hangi tercihin geçerli olduğunu sorun. Geri gelen kararları kontrol etmek için ilgili oturumun `son-mesajlar.md` dosyasına bakın.

**Gizlilik.** Hafız kendi başına ağ isteği yapmaz. Kayıtlar bilgisayarda düz metin olarak saklanır. Geri eklenen içerik, kullandığınız uygulamanın modeline giden bağlamın parçası olabilir ve token tüketir. Maskeleme her hassas bilgiyi yakalayamaz. Hata bildirirken konuşma dosyalarınızı paylaşmayın.

## Claude Code nasıl çalışır?

1. Kısaltmadan önce, düzeltmelerinizin, yasaklarınızın, kararlarınızın ve onaylarınızın kelimesi kelimesine korunmasını isteyen bir özet talimatı verir.
2. Konuşma kaydını sondan okuyarak son kullanıcı mesajlarını, tarihleriyle ve en yenisi üstte olacak şekilde saklar. Asistan çalışırken gönderilen kuyruktaki mesajlar da buna dahildir.
3. Kısaltma bittiğinde oluşan özeti arşivler. Aynı konuşmanın en son beş özeti tutulur.
4. Konuşma yeniden açıldığında saklanan mesajları üç ayrı parça halinde geri verir. Açılmış becerilerin adlarını da hatırlatır.

Claude tarafında son mesajlarda zaten görünen kararlar için kullanıcı ve asistan başına en çok iki hatırlatma kalır. Yer darsa bu tekrarlar da atlanır. Karar arşivi değişmez. Süren işlerin ayrıntıları sığmadığında önce adları kısalır, gerekirse yalnız kimlikleri gösterilir. Böylece sonucun gelip gelmediğini kontrol edebilirsiniz.

Paket örnek ayarlarla gelir. Kendi konuşma kayıtlarınız kurulumdan sonra yerel olarak oluşur. Mevcut konuşma geçmişinizi değiştirmez.

## Kurulum

Bu bölüm Claude Code içindir. Codex kullanıyorsanız [Codex kurulumuna geçin](#codex-cli-ve-masaüstü).

Bilgisayarınızda **Node.js 22 veya üstü** ve Claude Code bulunmalı. Ek paket indirmeniz gerekmez. macOS ve Linux içindir. Windows 11'de de denendi: kurulum, kaldırma ve gerçek bir sıkıştırma çalıştı. Windows'ta **Git for Windows** kurulu olmalı, çünkü kanca komutları Git Bash ile çalışır (PowerShell ya da cmd ile çalışmaz). Kurucu Windows'ta ev klasörünü `USERPROFILE`'dan alır; nvm-windows ya da Volta gibi bir sürüm yöneticisi kullanıyorsanız kurulumdan önce `HAFIZ_NODE` ile kalıcı `node.exe` yolunu verin. Codex ayağı Windows'ta yalnız deneme klasöründe sınandı, gerçek Codex içinde denenmedi.

İndirdiğiniz Hafız klasöründe bir terminal açıp tek komutu çalıştırın:

```sh
node install.mjs
```

Kurucu önce mevcut ayarın zaman damgalı yedeğini alır, kanca dosyalarını `~/.claude/hafiz/` içine kopyalar ve `~/.claude/settings.json` dosyasına kayıtlarını ekler. Diğer ayarları ve kancaları korur. Tekrar çalıştırıldığında aynı kayıtlar çoğalmaz; düzenlediğiniz Hafız ayarları korunur. Claude Code'un sonraki konuşma kısaltmasında devreye girer.

Kancalara yazılan Node yolu sürüme bağlı olmaz: çalışan Node Homebrew (Cellar), nvm, fnm, Volta veya asdf gibi sürümlü bir klasördeyse, aynı ikiliye çıkan kalıcı yol (örneğin `/opt/homebrew/bin/node`) yazılır; Codex kurucusu da aynı çözümü kullanır. Kalıcı yol bulunamazsa kurucu uyarı verir: Node güncellenince kurulumu yeniden çalıştırın (ya da `HAFIZ_NODE` ortam değişkeniyle kalıcı yolu verin). `settings.json` sembolik bağsa bağın hedefine yazılır, dosya izni korunur; ayar yedeklerinden yalnız son beşi tutulur.

Hiçbir şeyi değiştirmeden önce yapılacakları görmek için:

```sh
node install.mjs --kuru
```

İsterseniz aynı kurulumda `autoCompactWindow` değerini de yazdırabilirsiniz:

```sh
node install.mjs --pencere 500000
```

Bu seçenek verilmezse mevcut pencere ayarı korunur. Hafız, kullanılan modelin veya uygulamanın desteklediği konuşma uzunluğunu artırmaz.

Compact kapısının (aşağıda, Ayarlar bölümünde) 375-385 bin aralığında çalışması için önerilen değer `408000`'dir: Claude Code otomatik kısaltmayı ayardaki pencereden yaklaşık 33 bin önce, yani 375 binde dener. Kurucu, pencere bu değerde değilse çıktıda bir öneri satırı yazar; ayarı kendiliğinden değiştirmez:

```sh
node install.mjs --pencere 408000
```

## Kaldırma

İndirdiğiniz Hafız klasöründe:

```sh
node uninstall.mjs
```

Yalnız Hafız'a ait kanca kayıtlarını kaldırır; değiştirmeden önce ayarın yedeğini alır. Diğer kancalar ve pencere ayarı korunur. Önizleme için `node uninstall.mjs --kuru` kullanılabilir.

Program dosyaları, ayar yedekleri ve konuşma arşivi silinmez. Tamamen kaldırmak isterseniz, kaldırma tamamlandıktan sonra `~/.claude/hafiz/` ile `~/.claude/hafiz-durum/` klasörlerini kendiniz silebilirsiniz. Özel bir arşiv konumu seçtiyseniz arşiv oradadır. Ayar yedekleri `~/.claude/settings.json.hafiz-yedek-...` adlarıyla durur; gerekmeyenleri kendiniz silebilirsiniz. Değişiklik yapmayan tekrar kurma/kaldırma işlemleri yeni ayar yedeği oluşturmaz.

## Ayarlar

Kurulumdan sonra **`~/.claude/hafiz/hafiz-ayar.json`** dosyasını bir metin düzenleyicide açın. Paket içindeki ilk ayar dosyası `hooks/hafiz-ayar.json` konumundadır. Sonraki kısaltmada yeni ayarlar okunur.

| Ayar | İlk değer | Anlamı |
| --- | --- | --- |
| `durumDizini` | `~/.claude/hafiz-durum` | Son mesajların ve özetlerin saklandığı klasör. |
| `saklamaGunu` | `7` | Bu kadar gündür güncellenmeyen konuşma klasörleri temizlenir. |
| `boyutMB` | `50` | Arşiv bu eşiği aşınca en eski konuşmalar önce temizlenir. |
| `toplamKarakter` | `80000` | Saklanacak mesaj metinlerinin toplam üst sınırı. |
| `mesajKarakter` | `5600` | Tek mesajın üst sınırı; uzunsa başı ve sonu korunarak arası kırpılır. |
| `parcaSayisi` | `3` | Konuşmaya geri verilen parça sayısı. |
| `parcaKarakter` | `9500` | Her parçanın, başlık ve satır sonu dahil üst sınırı. |
| `ozetSayisi` | `5` | Her konuşmada tutulacak son özet sayısı. |
| `dil` | `tr` | Hazır metinlerin dili: Türkçe için `tr`, İngilizce için `en`. Mesajlarınız çevrilmez. |
| `ozetDili` | `tr` | Özetin hangi dilde yazdırılacağı (`tr` ya da `en`); geçersizse `dil` kullanılır. Claude'un şablon başlıkları (`All user messages`, `Files and Code Sections`) çevrilmez. |
| `sonMesajAdedi` | `20` | Kısaltmadan önceki son bu kadar metin mesajı (sizin ve asistanın, konuşma sırasıyla; araç çağrısı sayılmaz) karakter bütçesine bakılmadan geri verilir; hiçbiri düşmez. Parçalara sığmazlarsa önce asistan mesajları, sonra en uzun mesajlar baş ve sonu tutularak kırpılır ve başlıklarına `KIRPIK: özgün N karakter` yazılır; geri basımın başı kaç mesajın tam, kaçının kırpık olduğunu söyler. `0` eski davranıştır (yalnız sizin mesajlarınız, bütçe sınırıyla). |
| `asistanMesajKarakter` | `1200` | Geri verilen asistan mesajının üst sınırı (300-5600); uzunsa başın üçte ikisi ve sonun üçte biri kalır, arada atlanan karakter sayısı yazılır. Son mesajlar toplamı 60.000 karakteri geçerse asistan mesajları bunun yarısına iner; sizin mesajlarınız tam kalır. Claude'un kendi koruduğu son mesajlar ikinci kez basılmaz. |
| `asistanKararTavani` | `40` | Asistanın kendi mesajlarından çıkarılan karar ve söz cümlelerinin (cümle başı en çok 240 karakter) kısaltmadan kısaltmaya biriken üst sayısı; `0` kapatır. |
| `kapi` | `{ "acik": true, "alt": 375000, "olagan": 380000, "tavan": 385000 }` | Compact kapısı (aşağıya bakın). `acik: false` kapıyı kapatır; üç sayı pozitif tam sayı ve `alt ≤ olagan ≤ tavan` olmalı, aksi halde üçü de ilk değerlere döner. |

### Compact kapısı

Otomatik kısaltmayı 375-385 bin token aralığında tutar. Kapı ayrı bir kanca değil, `compact-oncesi` kancasının içindedir; karar, döküm yazılmadan önce verilir. Engellenen denemede döküm yazılmaz, özet talimatı basılmaz ve günlük dolmaz. Kanca çıkış koduyla 2 ve tek satırlık bir nedenle (`Hafız: compact 380 bine kadar bekletildi (ölçüm 377k).`) döner; Claude Code bunu başarısızlık saymaz ve sonraki model isteğinde yeniden dener.

- Ölçüm 380 binin altındaysa (`olagan`) her otomatik deneme engellenir.
- 380 ile 385 bin (`tavan`) arasında iş sürüyorsa engellenir: son anlamlı kayıt bir araç çağrısı ya da araç sonucuysa tur bölünmez. İş sürmüyorsa (son kayıt yeni bir kullanıcı mesajı ya da yalnız metinli yanıt) kısaltma geçer.
- 385 bin ve üstünde her zaman geçer.
- `/compact` ile elle başlatılan kısaltma (`manual`) hiç engellenmez. Claude Code'un arka planda önceden hazırladığı ve boşta başlattığı kısaltmalar da otomatik sayılır, aynı kurala girer. İstek sığmayacak kadar büyürse Claude Code engele rağmen kısaltır.
- Ölçüm, konuşma kaydının sonundaki son ana zincir yanıtının kullanım sayılarına (giriş, önbellek okuma, önbellek yazma, çıkış), ondan sonra eklenen içeriğin uzunluğunun dörtte biri eklenerek bulunur. Alt ajan kayıtları karışmaz. Ölçüm okunamazsa ya da herhangi bir hata olursa kapı geçer (açık kalır).
- Kapı yalnız etkin pencerede çalışır. Pencere, `CLAUDE_CODE_AUTO_COMPACT_WINDOW` ortam değişkeninden, yoksa Claude ayar dizinindeki `settings.json` içindeki `autoCompactWindow` değerinden okunur (proje ve yerel ayar dosyaları okunmaz). Pencere yoksa ya da `pencere − 33000` değeri `alt`'ın altındaysa kapı devre dışıdır; küçük pencereli kullanıcıda kısaltma hiç engellenmez. 375 binde denemek için pencere `408000` olmalıdır (`node install.mjs --pencere 408000`).
- Codex, kendi otomatik sıkıştırma eşiğini kullanır. Hafız mevcut kancalarla kayıt tutar ve geri yükler.

**Parça sayısını değiştirirseniz kurulum komutunu yeniden çalıştırın.** Her parça için ayrı kanca kaydı gerekir; kurucu eski sayıyı günceller. Diğer ayarlar için yeniden kurulum gerekmez.

Sayısal değerler tam sayı olmalı. Parça sayısı 1–20, parça uzunluğu 2.000–9.500, saklama süresi 1–365 gün, boyut 1–1.024 MB, özet sayısı 1–100, toplam metin 1–1.000.000 karakter aralığına çekilir. Tek mesaj sınırı normalde en az 100 karakterdir; ilk parçanın başlığına yer bırakacak kadar küçültülür ve toplam metin sınırını aşmaz. Bozuk ya da okunamayan ayar belgesinde ilk değerler kullanılır; geçersiz türdeki alanlar da ilk değerlerine döner.

Özel durum konumu için Hafız'a ayrılmış **yeni, boş bir klasör adı** seçin. Hafız oluşturduğu klasöre `.hafiz-durum` sahiplik işaretini koyar. Önceden var olan rastgele bir özel klasörü sahiplenmez ve o klasörde otomatik silme yapmaz. Standart `.claude/hafiz-durum` düzeninde temizlik normal çalışır. Ev klasörü, disk kökü ve sembolik bağlantıyla dışarıdaki klasörler temizlik dışında kalır. Göreli konumlar ayar dosyasının bulunduğu klasöre göre yorumlanır; `~/` ev klasörüdür.

İleri kullanımda `HAFIZ_AYAR_DOSYASI` ile başka ayar dosyası, `HAFIZ_DURUM_DIZIN` ile başka durum konumu, `HAFIZ_PROJELER_DIZIN` ile başka konuşma kaydı kökü seçilebilir. Varsayılan konuşma kayıtları `~/.claude/projects/` altındadır. `HAFIZ_TEST=1` yalnız sınamaların kendi klasörlerinde temizlik yapabilmesi içindir; normal kullanımda ayarlamayın.

### Yerel uyarlama ve mevcut kanca zinciri

Kancaların bulunduğu klasöre isteğe bağlı bir `hafiz-yerel.mjs` koyup tercihlerinizi
`export default { … }` ile verebilirsiniz. `ortam` durum, proje ve test ortam
değişkenlerinin adlarını (`durum`, `projeler`, `test`), `durumDizini` durum
yolunu, `temizlikSoneki` ve `sahiplikIsareti` temizleme koşullarını,
`sureler` tazelik ve tarama sürelerini milisaniye olarak belirler
(`durumTazelikMs`, `taramaMs`). `metinler` başlıkları, talimatı ve diğer
çıktı metinlerini değiştirir. Parametreli metinler fonksiyon olarak,
`yapiTaklidi` ise düzenli ifade olarak verilir. Eksik veya yanlış tipteki
alanlar paket varsayılanlarını kullanır. `metinler.ozetTalimati` verildiğinde
bile dil satırı, 8.000-10.000 karakterlik uzunluk hedefi ve geri basılanı
tekrarlama kuralı çekirdekten talimatın sonuna eklenir; yerel metin bunları
zaten içeriyorsa ikinci kez yazılmaz.

Kurucu, `settings.json` içinde aynı klasörden çalışan PreCompact, PostCompact
ve SessionStart(compact) kancalarını tanır. Klasör paket hedefinin dışındaysa
ve ortak çekirdeği içeriyorsa yalnız oradaki beş modülü günceller. Değişen
dosyaların yedeğini alır, yerel uyarlamayı ve JSON ayarını korur, varsa eski
paket kayıtlarını kaldırır. `node install.mjs --kuru` zinciri, eksik parçaları
ve dosya farklarını yazmadan gösterir.

## Uzun konuşmalarda kararlar ve olaylar

Claude ve Codex, her kısaltmada aynı oturumun bir önceki kaydını yeni konuşma bölümüyle birleştirir. Kullanıcı kararları, asistanın seçimleri ve sözleri, kullanıcının bildirdiği olaylar ve asistanın bildirdiği sonuçlar ayrı listelerde tutulur. Sonraki kısaltma için kaynak önceki özet yerine tarihli mesajlardır. İki uygulamanın konuşma arşivleri ayrıdır.

- Varsayılan üst sınırlar sırasıyla 120, 40, 40 ve 20 kayıttır. Asistan kararlarının sınırı ayarlanabilir. Metin seçimi kurallara dayanır. Her olayı tanıma veya sınırsız hatırlama garantisi yoktur.
- Listeden düşen kullanıcı ve asistan kararları aynı oturum klasöründeki `karar-arsivi.md` dosyasında birebir kalır. Liste bütün kararları gösteremediğinde bu dosyanın yolu kısaltma sonrasında bildirilir. Dosya en çok 1.500'er karar tutar ve oturum klasörüyle birlikte temizlenir.
- “İkisini de uygula” gibi kısa yanıtlar, yanıtladıkları soru, öneri veya alıntıyla birlikte saklanır. Claude Code soru kartlarına verilen yanıtlar da sorusuyla kaydedilir.
- Son özet 18.000 karakteri aşmışsa sonraki kısaltmada en çok 16.000 karakter istenir.
- Eski bir tercih açıkça aynı alan adıyla değiştirildiğinde, örneğin “Renk tercihim: mavi” ardından “Renk tercihim: yeşil” geldiğinde karar listesinde son değer kalır. Diğer çelişkilerde konuşmadaki son kullanıcı düzeltmesini ve kaynağını kontrol edin. Geçmiş onaylar yeni işlemler için izin vermez.
- Geri yükleme alanı dolduğunda güncel kararlara, düzeltmelere ve ilk bağlama yer ayrılır. Eksik ayrıntı için kancanın bildirdiği `son-mesajlar.md` dosyasının başındaki ilgili bölüme bakın. Ekrandaki saatler aynı UTC günü içinde kısalabilir. Dosyada tam tarih ve saat korunur.
- Codex aynı oturumun yeni bağlamına eksiksiz aktardığı bir kullanıcı mesajını zaten gösteriyorsa Hafız ikinci kopyayı atlar. Bunun için hem `retained_context` içindeki tam kayıt hem de `replacement_history` içindeki kullanıcı metni eşleşmelidir. Kırpma, eksik veri veya belirsiz tekrar sayısında olağan geri yükleme sürer. Orijinal kayıt değişmez.
- Oturumun ilk kullanıcı mesajı (`ilkMesaj`) ardışık sıkıştırmalarda hedef çapası olarak saklanır ve son mesaj penceresinden düştüğünde başlıkta hatırlatılır; ekranda zaten görünüyorsa yinelenmez.
- `node hooks/hafiz-karne.mjs` üç uygulamanın (`--uygulama claude|codex|antigravity|hepsi`) özet ve sıkıştırma kayıtlarını birlikte gösterir.

`node --test hooks/compact-zincir.test.mjs` iki istemcide 20 devir boyunca eski döküm bölümüne erişimi kaldırarak kararları, olayları, düzeltmeleri ve aynı mesajın iki kez yüklenmesini sınar. Testler model çağırmaz.

## Gizlilik ve saklama

Hafız kendi başına ağ isteği yapmaz. Kaynak konuşma kaydını yalnız okur. Geri yüklenen metni kullandığınız uygulama kendi hizmetine iletebilir. Saklanan mesajlar ve özetler sizin konuşmanızın içeriğini taşıdığı için paketin paylaşılacak kısmı program dosyalarıdır; kişisel arşiviniz değildir.

Varsayılan olarak her konuşmanın `~/.claude/hafiz-durum/<konuşma>/` klasöründe:

- `son-mesajlar.json`: tarihleriyle son mesajların ve açık beceri adlarının kaydı.
- `son-mesajlar.md`: aynı kaydın okunabilir hali; her kısaltmada yenilenir.
- `ozet-<tarih>.md`: kısaltmanın oluşturduğu özet; en son beşi tutulur.

Aynı klasörde ayrıca:

- `son-mesajlar-<tarih>.json`: her kısaltmanın son mesajlar kaydının kopyası; en son beşi tutulur.
- `asama.json` kısaltmanın aşamasını tutar. Başlangıç kaydında `asama: "basladi"`, `olay`, `ts`, `tetik`, `onTokens`, `beklenenSn` ve `sonuc: null` bulunur. `kalemler`, son mesajların, iki karar listesinin, süren işlerin ve özetin kaydedilip kaydedilmediğini gösterir. Bir kalemde `false` bekliyor demektir. Sayı varsa o kadar kayıt saklanmıştır. `karne`, önceki geçerli sürelerin `gecen`, `ortanca10` ve eskiden yeniye `son10` değerlerini tutar. `beklenenSn`, son 20 geçerli sürenin yuvarlanmış ortancasıdır (kayıt yoksa 100).
- Bitişte aynı `olay` kimliğiyle `asama: "bitti"` yazılır. `sonuc` süreyi (`sureSn`), geri basılan kullanıcı ve asistan mesajı sayılarını, başı ve sonu tutularak kırpılan (`kirpikMesaj`) ve sığmayan (`dusenMesaj`) mesaj sayılarını, karar sayılarını, en yeni 12'şer karar metnini (`kararlar`, `asistanKararlari`) ve süren işçi sayısını (`isSayisi`) tutar. Asistan kararları en çok 200 karakterdir. Karar metinleri ortak olay günlüğüne yazılmaz. Dosya her güncellemede atomik olarak yer değiştirir ve yazılamazsa kısaltma sürer.

Durum kökünde iki günlük bulunur; ikisi de yalnız zaman, oturum kimliği, tetik (`auto`/`manual`), karar ya da neden kodu ve sayılar tutar, mesaj ya da özet içeriği yazılmaz. Her biri 2 MB ya da son 2.000 satırla sınırlıdır ve temizlik sırasında da budanır. Budama bir kilit dosyasıyla (`<günlük>.kilit`) yapılır: kilit başka süreçteyse budama atlanır, satır yine eklenir; 30 saniyeden eski kilit bayat sayılıp silinir. Budama sırasında başka oturumun eklediği satırlar korunur:

- `kapi.jsonl`: compact kapısının her kararı için bir satır (`ts`, `oturum`, `tetik`, `olcum`, `neden`, `sonuc`: `gecti` ya da `engelledi`).
- `olaylar.jsonl`: her kısaltma için bir satır (`tsBaslangic`, `tsBitis`, `sureSn`, `tetik`, `onTokens`, `oturum`, `ozetKarakter`, `kullaniciMesaj`, `asistanMesaj`, `kirpikMesaj`, `dusenMesaj`, `kullaniciKarar`, `asistanKarar`).

Durum kökünde sahiplik işareti ve sorun olduğunda `hata.log` bulunur. Günlük, tüm konuşmayı kopyalamaz; kısa hata açıklamalarını tutar ve yaklaşık 200 KB eşiğini aşınca son yaklaşık 50 KB'a küçültülür. Bir hata açıklaması dosya adı içerebilir.

Kullanıcı mesajları durum dosyalarına yazılmadan önce bilinen sır kalıpları (`sk-`, `sk-ant-`, GitHub, Slack, AWS ve Google anahtarları, `Bearer` belirteçleri, PEM özel anahtarları, `parola`, `şifre`, `secret`, `token`, `api_key` gibi adlardan sonra gelen değerler) `[gizlendi:<tür>]` ile değiştirilir; `=` ile ya da tırnak içinde (kaçışlı ve iç içe JSON dahil) yazılan atamalarda (`password=abcdef`, `"api_key": "..."`) değer her durumda gizlenir; cümle içindeki `parola: Kedi1234` gibi yazımlarda ise yalnız harf ve rakam karışık ya da uzun rastgele olan ve cümleyi bitiren değer gizlenir, düz kelime parola (`parola: karpuz`) gizlenmez. Bilinen sınır: `password: correct horse battery staple` gibi boşluklu parola cümleleri gizlenmez. Kısa ve küçük harfli çıplak değerler (`password = required`, `password=abc next`) ile 8.192 karakterden uzun tırnaklı değerler de gizlenmez; `pass` tek başına anahtar sayılmaz (`db_pass`, `pwd`, `client_secret`, `access_token`, `private_key` sayılır). Bu bir güvenlik duvarı değildir; bilinmeyen biçimdeki sırlar maskelenmeyebilir, özet arşivi de maskelenmez. Kapatmak için `hafiz-ayar.json` dosyasına `"sirMaskeleme": false` yazın (varsayılan: açık).

Klasör izinleri `0700`, dosya izinleri `0600` yapılır: normal dosya izinleri bakımından yalnız hesabınız erişebilir. Oturum adları dosya yolundan dışarı çıkamayacak biçime getirilir; geçici yazım dosyaları aynı klasörde oluşturulur ve yazım bitince taşınır veya hata halinde temizlenir.

Temizlik kısaltma öncesinde çalışır. Yedi günden eski konuşmalar silinir; 50 MB eşiği aşılırsa en eskilerden devam edilir. **O sıradaki konuşma silinmez**; bu nedenle boyut eşiği mutlak disk kotası değildir. Özet sayısı sınırı ise her yeni özet kaydında uygulanır. Kancalar devreden çıkarıldıktan sonra otomatik temizlik çalışmaz. Ayar yedekleri bu arşiv temizliğine dahil değildir.

Yanında başka söz bulunan yapıştırılmış sayfa ve dosya içerikleri geri verilen mesajlarda yer tutucuya dönüşür, sizin yazdıklarınız korunur. Claude Code’un kimlikli yapıştırma etiketi mesajın tamamını kaplıyorsa (örneğin yapıştırılmış uzun bir dikte) içerik, yapıştırıldığını belirten bir notla saklanır; sistem hatırlatmaları ayıklanır. Araç sonuçları, otomatik görev bildirimleri ve alt ajan kayıtları son kullanıcı mesajı sayılmaz. Bir alt ajan kendi konuşmasını kısaltınca Hafız ana konuşmanın arşivine dokunmaz: mesaj veya özet kaydı oluşturmaz, eski özetleri silmez, özet talimatı vermez; yalnız alt ajanın kendi görev tanımını geri verir. Özet arşivi, uygulamanın ürettiği özeti olduğu gibi saklar; yapıştırılmış içeriğin özette hiç geçmeyeceği garanti edilmez.

## Sınırlar

- Kancanın çıktısı için 10.000 karakter sınırı esas alınır. Hafız her çıktıyı en fazla 9.500 karakterde tutar; başlıklar da bu hesaba dahildir. Ölçü JavaScript metin uzunluğudur; bazı simgeler iki birim sayılır.
- Üç parça, saklanan 80.000 karakterin tümünü konuşmaya geri vermez. En yeni mesajlardan sığanlar gösterilir; kalanların okunabilir tam kaydı arşivde bulunur. Çok uzun mesajlar ve alıntılar belirtilen sınırlarda kırpılır; sıradan kısa mesajların metni korunur.
- Yalnız güvenilir kullanıcı mesajları seçilir. Kuyrukta gönderilen gerçek mesajlar dahil edilir; aynı iletinin kuyruk ve konuşma kaydındaki kopyaları bir kez sayılır.
- Kaynak kayıt taraması yaklaşık dört saniye ile sınırlıdır. 8 MiB üzerindeki kayıtlar için ayrı bir kurtarma yolu vardır. Hafız, 32 MiB’a kadar desteklenen kullanıcı kayıtlarında büyük görsel veya dosya ekini ayırıp metni korumaya çalışır. Claude’da işlem sırasında sıraya giren insan mesajları da kapsamdadır. Çok büyük, çok satırlı düz metinlerde son satırdaki açık düzeltme kurtarılabilir. Belirsiz içerik, kesik satırlar ve okuma sınırlarını aşan kayıtlar atlanabilir.
- Uzun mesajın ortasındaki karar, yasak ve teslim tarihleri de taranır. Mesajın tamamı geri gelmeyebilir. Son düzeltmeyi ayrı bir satıra yazmak tanınmasını kolaylaştırır. Codex ön kaydın güncelliğini doğrulayamazsa konuşma kaydını yeniden okur.
- Önbellek yoksa veya 30 dakikadan eskiyse, geri verme sırasında kaynak konuşma yeniden okunur.
- Okuma/yazma sorunu kısaltmayı durdurmaz. Kancalar hata durumunda da başarılı çıkış koduyla döner; özet öncesinde genel talimat verilir, diğer kancalar sessiz kalır. Tek istisna compact kapısıdır: bilerek, yalnız otomatik kısaltmada ve yalnız ölçüm sağlıklı okunduğunda çıkış koduyla 2 döner. Her hata kapıyı açık bırakır.
- Compact kapısı yalnız Claude Code'un otomatik kısaltmasını geciktirir; kısaltmanın 385 binin altında kalacağını garanti etmez. Claude Code'un kendi güvenlik ağı (istek sığmayacak kadar büyükse engele rağmen kısaltma) geçerli kalır. Kapı Codex'te yoktur.
- Hafız ayrı bir kalıcı hafıza hizmeti değildir; modelin bütün ayrıntıları hatırlayacağını veya verilen talimata her zaman uyacağını garanti etmez. Kısaltma olaylarını destekleyen bir Claude Code sürümü gerekir.

## Bağlam sayacı modu (isteğe bağlı)

Claude Code masaüstü uygulamasında, yazı kutusunun üstündeki satırın sağ ucunda tek bir hap gösterir: örneğin **436k / 500k** ve ince bir doluluk çubuğu. `k`, bin demektir. Sayı normal yazı rengindedir; çubuk ve çerçeve %80'den itibaren amber, %95'ten itibaren kırmızıdır. Renkler uygulamanın tema anahtarlarından gelir; açık ve koyu görünümü izler. Sol taraf boş kalır. Başka modların haplarını taşımaz veya yeniden çizmez; mod API'sinin her moda ayırdığı satırda durur.

Pencere, geçerli bir `autoCompactWindow` ayarı varsa ondan, yoksa modelin bildirdiği bağlam penceresinden okunur; sabit 500 bin kabul edilmez. Gösterilen üst sınır ile kısaltma noktası ayrı kavramlardır: Claude Code otomatik kısaltmayı ayardaki pencereden yaklaşık 33 bin önce başlatır (ayar 408 binse 375 binde, 370 binse 337 binde). Kısaltma noktası 398 bini aşmadıkça üst sınır `398k` olarak gösterilir (örneğin **122k / 398k**; Claude'un kendi 400k değerinden ayırt edilsin diye 398 seçildi), kısaltma noktası ölçekte kalın çentikle işaretlenir ve o noktadan itibaren renk kırmızıdır; başlık metni noktayı yazar (`Kısaltma 375 binde.`). Önerilen `autoCompactWindow` değeri `408000`'dir (compact kapısıyla aynı aralık). Kısaltma noktasına varmayan uyarı eşiği hiç çalışmayacağı için gösterilmez. Sayılar son model yanıtının giriş kullanımını gösterir, yazılmakta olan yanıtın canlı sözcük sayısını göstermez. Görünüm beş saniyede bir yoklanır ve tur bittiğinde yenilenir, ama bant yalnız değer değişince yeniden çizilir; böylece o sırada yapılan tıklamalar düşmez. Henüz ölçüm yoksa veya ölçüm okunamıyorsa hap gösterilmez. Sayaç herhangi bir model isteği göndermez.

`HAFIZ_SAYAC_ESIKLER` ortam değişkeniyle virgülle ayrılmış uyarı eşikleri (örneğin `370000,380000`) ölçekte çentik olarak işaretlenir; yoksa renkler yalnız %80 ve %95'te değişir. Ölçüm bir süre yenilenemezse sayının başındaki `~` eski ölçümü gösterdiğini söyler. Kısaltmadan sonra sayaç önceki ve yeni boyutu yan yana gösterir; pakette geri yükleme kanıtı kaynağı olmadığı için yanındaki işaret `?` kalır.

Sayı her dolulukta tıklanabilir. %80'den itibaren sayının yanında **Temiz compact** yazısı da görünür ve o da aynı düğmenin parçasıdır. Basınca **Compact edilsin mi? Evet / Vazgeç** sorusu açılır; sayı soru sırasında da görünür kalır. Cevap verilmezse soru sekiz saniye sonra kendiliğinden kapanır. Evet, `/compact` ile aynı kısaltma işlemini başlatır. Özette işin durumunu, kullanıcının kararlarını ve düzeltmelerini korumasını ister. Hafız'ın mesaj saklama kancaları kuruluysa bu kısaltmada da çalışır. Sayaç tek başına kullanılabilir; Hafız kancalarına veya başka bir moda bağımlı değildir.

**Konuşma sürerken de onay verilebilir.** Başka oturumdan gelen bir mesajla başlayan turlar da buna dahildir. Evet'e basınca compact sıraya girer, hapta “Compact sırada · tur bitince” yazar ve işlem tur bitince çalışır; başlayınca “Kısaltılıyor…” görünür. Sıradayken veya kısaltma sürerken sayaca basmak bir şey yapmaz. Komut sıraya alınamazsa tur bitince doğrudan kısaltma denenir. O da olmazsa bildirim bunu açıklar ve tur bitince yeniden denemenizi ister; başka kendiliğinden tekrar denenmez.

### Sayacı kurma

İşlev kancaları mod API'sini destekleyen Claude Code sürümü gerekir. Bu mod **2.1.325** sürümünün API belgesine göre hazırlanmış, **2.1.326** sürümünün sınama aracıyla doğrulanmıştır. Ana paketin `node install.mjs` kurucusu sayacı kurmaz.

İndirdiğiniz Hafız klasöründe terminal açın. Mod belgesinin yerel eklenti kataloğu yöntemiyle:

```sh
claude plugin marketplace add ./
claude plugin install hafiz-sayac@hafiz --scope user
```

Masaüstü uygulamasındaki yerel Claude Code konuşmasında `/reload-plugins` çalıştırın; gerekirse konuşmayı yeniden açın. `claude plugin list` çıktısında sayacın kaynağı indirdiğiniz klasör olarak görünür. Yerel katalog yöntemi bu klasörü okuduğu için klasörü koruyun; düzenleme yaptıysanız `/reload-plugins` ile tekrar okutabilirsiniz. Buradaki kurulumun adı `hafiz`, eklentinin adı `hafiz-sayac`tır.

Yalnız geliştirme sırasında, kalıcı kurulum yerine mod belgesinin `claude --plugin-dir ./mod/hafiz-sayac` yolu da kullanılabilir. Masaüstünün başlattığı yerel süreçler için eşdeğeri, kullanıcı ayarlarındaki `env` nesnesine `CLAUDE_CODE_PLUGIN_DIRS` eklemektir; değeri sayacın klasörünün mutlak konumu olmalıdır. Bu yolu seçerseniz var olan `env` alanlarını koruyun; aynı mod için iki yükleme yöntemini birlikte kullanmayın.

### Sayacı kaldırma

```sh
claude plugin uninstall hafiz-sayac@hafiz --scope user
```

Ardından masaüstündeki konuşmada `/reload-plugins` çalıştırın veya konuşmayı yeniden açın. Bu katalogdan başka eklenti (örneğin `hafiz-iz`) kullanmıyorsanız `claude plugin marketplace remove hafiz` ile katalog kaydını da kaldırabilirsiniz. Geliştirme yolunu kullandıysanız ilgili `--plugin-dir` seçeneğini veya `CLAUDE_CODE_PLUGIN_DIRS` listesinden yalnız bu modun konumunu kaldırıp konuşmayı yeniden açın. Hafız'ın mesaj kancaları ve arşivi etkilenmez; sayaç dosya veya günlük oluşturmaz, kendi yenileme saati oturum bitince kapanır.

### Sayacı doğrulama

Gerçek uygulamaya kurmadan, Hafız klasöründe:

```sh
claude plugin validate mod/hafiz-sayac --strict
claude plugin validate . --strict
claude plugin test mod/hafiz-sayac
```

Son komut API'nin kendi sınama ortamında masaüstü ve terminal çizimlerini, onay akışını, tur durumunu ve bildirimleri dener. Uygulamanın gerçek boyaması bu ortamın kapsamı dışındadır. `node --test` ayrıca hesap sınırlarını, eski onay basışlarını, çift basışı ve yenileme saatinin kapanmasını sınar; mevcut kanca sınamalarını da çalıştırır.

## Süren işin izi modu (isteğe bağlı)

Claude Code masaüstü uygulamasına özgü ikinci bir isteğe bağlı moddur (`hafiz-iz`); Codex'te karşılığı yoktur. Konuşma sürerken üç şeyin küçük bir kaydını tutar: son 12 kullanıcı mesajı, görev listesi ve verilen işler (alt ajan ve yan oturum başlıkları). Konuşma kısaltıldıktan sonra bu kayıt sistem isteminin sonuna "SÜREN İŞİN İZİ" bölümü olarak eklenir; böylece özet neyi atlarsa atlasın model işin nerede kaldığını görür. Kısaltma olmadan hiçbir şey eklenmez. Kayıt konuşmaya bağlıdır: geri sarma ve konuşmayı çatallama ile doğru kalır. Alt ajanın mesajları ve `/` ile başlayan komutlar kaydedilmez; bilinen sır kalıpları (`sk-`, `ghp_`, `Bearer`, `password: ...` gibi) yazılmadan önce `[gizli]` yapılır. Bölüm 8000 karakteri geçmez, en eski mesajlar önce düşer.

Örnek bölüm (uydurma veri):

```text
SÜREN İŞİN İZİ (hafiz-iz modu; konuşmaya bağlı, geri sarma ve fork ile doğru kalır)

Görev listesi:
[x] Hata kaydını oku
[>] Sınamayı yaz
[ ] README'yi güncelle

Kullanıcının son mesajları (yeni → eski):
- 2026-01-15T10:42:07.000Z Sınamayı önce yaz, kodu sonra değiştir.
- 2026-01-15T10:30:51.000Z Hata kaydını okuyup bana özetle.

Verilen işler:
- 2026-01-15T10:35:12.000Z kodu tara (Agent)
```

Mod yalnız bu bilgiyi Claude Code'un kendi konuşma kaydında tutar. Kendi başına dosya yazmaz, günlük tutmaz, ağa çıkmaz ve model çağrısı yapmaz.

**Başlıktaki ad.** Varsayılan başlık "Kullanıcının son mesajları"dır. Kendi adınızı isterseniz Claude Code kullanıcı ayarındaki `env` nesnesine (var olan alanları koruyarak) `HAFIZ_KULLANICI_ETIKETI` ekleyin; başlık `Son mesajlar (Ayşe; yeni → eski):` biçimini alır. Boşluklar toplanır ve değer en çok 60 karaktere kesilir. Mod dosya okumadığı için bu değer Hafız'ın `hafiz-ayar.json` dosyasından değil ortam değişkeninden gelir (Codex sürümündeki `kullaniciEtiketi` ayarının karşılığı budur).

### İz modunu kurma

Sayaçla aynı yerel katalogdan kurulur; ana paketin `node install.mjs` kurucusu bu modu kurmaz. İşlev kancaları mod API'sini destekleyen bir Claude Code sürümü gerekir (2.1.336 ile sınandı; 2.1.330'da modun bir sınaması geçmiyor). İndirdiğiniz Hafız klasöründe:

```sh
claude plugin marketplace add ./
claude plugin install hafiz-iz@hafiz --scope user
```

Sayacı daha önce aynı yöntemle eklediyseniz ilk satırı atlayın. Ardından masaüstündeki konuşmada `/reload-plugins` çalıştırın; gerekirse konuşmayı yeniden açın. Katalog bu klasörü okuduğu için klasörü koruyun. Geçici olarak durdurmak için `claude plugin disable hafiz-iz@hafiz`, yeniden açmak için `claude plugin enable hafiz-iz@hafiz` kullanın (ikisinden sonra da `/reload-plugins`).

### İz modunu kaldırma

```sh
claude plugin uninstall hafiz-iz@hafiz --scope user
```

Ardından `/reload-plugins` çalıştırın veya konuşmayı yeniden açın. Başka eklenti kullanmıyorsanız `claude plugin marketplace remove hafiz` ile katalog kaydını da kaldırın; `HAFIZ_KULLANICI_ETIKETI` eklediyseniz onu ayarlardaki `env` nesnesinden silin. Mod hiçbir dosya oluşturmadığı için başka temizlik gerekmez. Daha önce yazılmış kayıt yalnız o konuşmaların kendi kaydında durur ve konuşma silinince gider; mod kaldırıldıktan sonra istemlere hiçbir şey eklenmez. Hafız'ın mesaj kancaları ve arşivi etkilenmez.

### İz modunu doğrulama

```sh
claude plugin test mod/hafiz-iz
claude plugin validate mod/hafiz-iz --strict
```

İlk komut modun 15 sınamasını gerçek çalışma ortamında koşar. `npm test` ise aynı modun etiket davranışını ve temel akışını Node içinde, taklit bir ortamla sınar (Node bu sürümde TypeScript dosyası çalıştıramıyorsa o sınamalar atlanır).

## Kısaltma ekranı

### Defter (varsayılan)

Kısaltma başladığında **Hafız defteri** paneli açılır. Sayaç kısaltma sırasında amber, bitince turkuazdır. Kararlar, son mesajlar ve süren işler kaydedildikçe satırlarına onay işareti gelir. Kısaltma bitince kullanıcının ve asistanın en yeni kararları açılır. Paneli kapattıktan sonra `/defter` ile yeniden açabilirsiniz.

Süre karnesi bir önceki kısaltmanın süresini ve son 10 geçerli sürenin ortancasını gösterir. Çubuklarda en yeni süre sağdadır. Kısaltma bitince kendi çubuğu turkuaz görünür. İlk kısaltmada geçmiş satırı görünmez. Son 20 kısaltmanın tarihini, süresini, tetik türünü, kısaltma öncesi jeton ve kırpılan veya düşen mesaj sayılarını `node hooks/hafiz-karne.mjs` ile görebilirsiniz.

```sh
claude plugin marketplace add ./
claude plugin install hafiz-defter@hafiz --scope user
```

Ardından `/reload-plugins` çalıştırın ya da konuşmayı yeniden açın. Şerit kuruluysa `claude plugin disable hafiz-serit@hafiz --scope user` ile kapatabilirsiniz. Defter'i kaldırmak için `claude plugin uninstall hafiz-defter@hafiz --scope user` kullanın. Dar terminalde otomatik panelin oturması için alan gerekebilir. `/defter` komutuyla doğrudan açabilirsiniz.

```sh
claude plugin test mod/hafiz-defter
claude plugin validate mod/hafiz-defter
```

### Şerit (seçenek)

Konuşma kısaltılırken istem kutusunun üstünde tek satırlık bir şerit gösterir: `Hafız topluyor  0:42 / ~1:40`. Sağdaki süre, son kısaltmaların ortanca süresinden gelen tahmindir (kayıt yoksa 100 saniye). Kısaltma bitince şerit 20 saniye boyunca sonucu söyler: `Toplandı · 1:38 · 20 mesaj, 4 kararın, 6 kararım yerinde`; uzun olduğu için baş ve sonu tutularak kısaltılan mesaj varsa onu da yazar. Kısaltma başarısız olur ya da atlanırsa 10 saniye `Toplanamadı` görünür. Alt ajan kısaltmalarında ve görünmeyen ön hazırlıkta şerit çıkmaz.

Mod yalnız okur: sayıları Hafız'ın durum klasöründeki `asama.json` dosyasından alır, hiçbir dosya yazmaz, ağa çıkmaz. Dosya yoksa ya da eski bir kısaltmadan kalmışsa süre yine görünür, sayı yazılmaz.

#### Şeridi kurma, kaldırma, doğrulama

```sh
claude plugin marketplace add ./
claude plugin install hafiz-serit@hafiz --scope user
```

Ardından `/reload-plugins` çalıştırın ya da konuşmayı yeniden açın. Kaldırmak için `claude plugin uninstall hafiz-serit@hafiz --scope user`. Doğrulama:

```sh
claude plugin test mod/hafiz-serit
claude plugin validate mod/hafiz-serit
```

## Codex (CLI ve masaüstü)

Hafız, Codex CLI ve Codex masaüstü için de kurulabilir (codex-cli 0.171.0 kayıt biçimine göre hazırlandı). Claude sürümünden bağımsızdır: ayrı kurulum ve kaldırma komutları, ayrı kurulu klasör ve ayrı arşiv kullanır. `hooks/` içindeki iki ortak yardımcıyı (`compact-ortak.mjs`, `hafiz-ayar.mjs`) kendi klasörüne kopyalayıp kullanır; `install.mjs` ve `uninstall.mjs` dosyalarını kullanmaz; paketin hiçbir Claude dosyasını değiştirmez.

Codex'te üç kanca çalışır:

1. **PreCompact:** kısaltma başlamadan önce, Codex'in oturum kaydından (`sessions` altındaki `rollout-*.jsonl`) kullanıcının son mesajlarını sondan okuyup saklar. Codex'in kullanıcı adına eklediği metinler (`AGENTS.md`, `environment_context` vb.) atılır; görsel ve ek dosyalar kısa bir notla gösterilir; yanıt notlarında seçilen metin ile istek düz yazıya çevrilir. Açık beceri adlarını da toplar.
2. **PostCompact:** kayıtta düz metin bir özet varsa son beş özeti arşivler.
3. **SessionStart (yalnız `compact`)** kullanıcının en yeni mesajlarını başa alır. Varsayılan olarak son 20 mesaja yer ayırır. Sığmayanlar işaretli biçimde kısalır. Çok dar ayarda kaçının eksik kaldığını bildirir. Asistanın en son üç nihai yanıtı ve karar cümleleri ayrı bir kayıt olarak, yer varsa eklenir. Ara yorumlar, araç çıktısı ve akıl yürütme bu kayda alınmaz. Kayıt listesi `son-mesajlar.md` içindedir. İsteğe bağlı `ekSatir` en çok 500 karakterdir.

Codex, sığmayan mesajlardan ve uzun mesajların kırpılan ortasından en çok üçer karar cümlesini yer elverdiğince sona ekler. Kırpma öncesi tarama, maskelemeden sonra en çok 262.144 karakterlik mesajlarda yapılır. Her iki uygulamada da kısa seçimler ve yasaklar karar listesine girebilir. Alıntı satırları ve Markdown kod blokları kullanıcı kararı sayılmaz.

### Kurulum

Node.js 22 veya üstü yeterlidir. Codex ayar klasörü `CODEX_HOME` ortam değişkeniyle, yoksa `~/.codex` olarak alınır. İndirdiğiniz Hafız klasöründe:

```sh
node install-codex.mjs --kuru   # yapılacakları gösterir, hiçbir dosyayı değiştirmez
node install-codex.mjs
```

Kurucu şunları yapar:

- Kanca dosyalarını `$CODEX_HOME/hafiz/` içine kopyalar. Var olan `hafiz-ayar.json` korunur; özet talimatı ayardaki dile göre `ozet-talimati.md` olarak yazılır.
- `hooks.json` içindeki mevcut her şeyi olduğu gibi bırakır; PreCompact, PostCompact ve SessionStart (`^compact$` eşleşmesi) listelerinin sonuna birer Hafız grubu ekler. Tekrar kurulumda kopya oluşmaz.
- `config.toml` içinde `compact_prompt` ya da `experimental_compact_prompt_file` yoksa, ilk tablo başlığından önce `experimental_compact_prompt_file` satırını (`# hafiz-codex: özet talimatı` işaretiyle) ekler. Böyle bir ayarınız varsa ona dokunmaz ve bunu bildirir; bu durumda Hafız'ın özet kuralları özete eklenmez, mesaj saklama yine çalışır.
- Codex bir kancayı yalnız güvenildiyse çalıştırır. Kurucu güven kaydını (`[hooks.state."..."]` tabloları) yazar. Güven özeti formülü, `config.toml` içindeki sizin mevcut kayıtlarınızla önce sınanır; uyuşmazsa güven yazılmaz ve Codex'te `/hooks` ya da Ayarlar > Kancalar'dan Hafız kancalarına güvenmeniz istenir. Sınanacak mevcut kayıt yoksa güven yine yazılır ve kurucu bunu uyarıyla belirtir. Açık Codex oturumları ayarları yeniden okumayabilir; kurulumdan sonra yeni bir oturum açın.
- `hooks.json` ve `config.toml` değişecekse önce `*.hafiz-yedek-...` adıyla yalnız sizin okuyabileceğiniz bir yedek alınır. Değişiklik yoksa yedek alınmaz. Yaptıklarının kaydı `$CODEX_HOME/hafiz/kurulum-kaydi.json` dosyasındadır.

### Ayarlar

`$CODEX_HOME/hafiz/hafiz-ayar.json` (paketteki ilk hali `codex/hooks/hafiz-ayar.json`). Sayısal ayarlar ve `dil` yukarıdaki Ayarlar bölümündeki tabloyla aynıdır. Farklar:

| Ayar | İlk değer | Anlamı |
| --- | --- | --- |
| `durumDizini` | `../hafiz-durum` | Ayar dosyasının bulunduğu klasöre göre çözülür; yani `$CODEX_HOME/hafiz-durum`. Claude arşivi ile karışmaz. |
| `kullaniciEtiketi` | `null` | Geri basılan başlıkta "KULLANICININ" yerine görünecek ad (en çok 60 karakter). |
| `execOturumlari` | `false` | `codex exec` ile başlatılan oturumlar varsayılan olarak dışarıda tutulur. `true` yaparsanız onlar da saklanır ve geri basılır. |

`SessionStart` için `additionalContextLimit` 15000 olarak kalır. Geri gelen metin `parcaSayisi × parcaKarakter` sınırını, 14.000 karakteri ve 14.500 UTF-8 baytı aşmaz. `sonMesajAdedi` öncelikli kullanıcı mesajlarının sayısıdır. Uzun içerikte kayıt başına sınır ve toplam sınır birlikte uygulanır.

Sıkıştırma zamanını Codex belirler. Bu bilgisayardaki modelin desteklediği bağlamı doğruladıktan sonra `model_context_window` ile pencere, `model_auto_compact_token_limit` ile hedef, `model_auto_compact_token_limit_scope` ile sayım seçilebilir. Kurucu bu üç değeri değiştirmez. Claude’daki aşamalı bekleme kapısı Codex’e taşınmaz. Özet için başka bir model çağrılmaz. [Codex ayarları](https://developers.openai.com/codex/config-reference/) ve [kancalar](https://developers.openai.com/codex/hooks/) (13.12.2026).

### Kaldırma

```sh
node uninstall-codex.mjs --kuru   # önizleme
node uninstall-codex.mjs
```

Yalnız Hafız'a ait olanı kaldırır: `hooks.json` içindeki, komutu kayıtla birebir eşleşen işleyiciler; `config.toml` içinde anahtarı ve özet değeri kayıttakiyle aynı olan güven tabloları; ve değeri hâlâ Hafız'ın kurduğu dosya olan özet talimatı satırı. Siz değiştirdiyseniz o satıra ya da tabloya dokunulmaz. Değiştirmeden önce yedek alınır. Program dosyaları, ayar, özet arşivi ve yedekler silinmez; komut, tam silme için hangi klasörleri silebileceğinizi yazar (`$CODEX_HOME/hafiz` ve `$CODEX_HOME/hafiz-durum`).

Codex güven kaydını grup sırasıyla tuttuğu için, Hafız grubundan sonra sizin eklediğiniz bir kanca grubu varsa kaldırma o grubun sırasını değiştirir ve onu `/hooks` üzerinden yeniden onaylamanız gerekebilir; komut bu durumu uyarıyla bildirir. Hafız kendi gruplarını her zaman listenin sonuna ekler ve var olan grubu yerinde günceller.

### Sınırlar

- **Şifreli özet arşivlenemez.** OpenAI modellerinde Codex özeti şifreli bir kayıt olarak tutar; PostCompact yalnız kayıtta düz metin özet varsa (`compacted` kaydının `message` alanı doluysa) arşivler. Şifreli ya da boş özet sessizce atlanır. Kullanıcı mesajlarının saklanması özetten bağımsızdır ve her durumda çalışır.
- **Özet talimatının uygulanıp uygulanmadığı doğrulanamadı.** `experimental_compact_prompt_file`, Codex'in özetleme isteğinde kullandığı talimatın yerine geçer; OpenAI'nin uzak kısaltma yolunda (özet şifreli üretildiğinde) uygulanıp uygulanmadığı doğrulanamadı. Bu yüzden asıl güvence, özete bağlı olmayan geri basımdır.
- **Alt ajan ve `codex exec` oturumları dışarıdadır.** Bir alt ajanın kancası şu işaretlerin her biri tek başına yeterli olacak biçimde reddedilir: girdide `agent_id` ya da `agent_type`; oturum kaydının ilk satırının kök kullanıcı oturumu olmaması; oturum kimliğinin kancaya gelen `session_id` ile eşleşmemesi. Reddedilen alt ajan mesaj ya da özet kaydı oluşturmaz, çıktı vermez ve ana oturumun arşivine dokunmaz. `codex exec` oturumları `execOturumlari` ile açılabilir.
- Kayıt dosyası yalnız Codex'in `sessions` ve `archived_sessions` klasörlerinden (gerçek yol olarak) kabul edilir; göreli yol, bağlantı ile dışarı çıkan ya da başka klasördeki dosya reddedilir.
- Kayıt biçimi Codex'in iç ayrıntısıdır ve sürümler arasında değişebilir. Tanınmayan kayıtlar atlanır; geri basım gerekli bilgiyi bulamazsa çıktı vermez, kısaltmayı durdurmaz. Her kanca hata durumunda da başarılı çıkış koduyla döner.
- Okuma sınırları Claude sürümüyle aynıdır: yaklaşık dört saniye, bozuk ve sekiz MB'ı aşan satırlar atlanır. Toplam geri tarama 128 MiB ile sınırlıdır.
- Devam eden iş izi (`update_plan`, `apply_patch`, `write_file`, `edit_file`, `spawn_agent`) geri basıma eklenir ve `olaylar.jsonl` dosyasına yalnızca özet sayılar yazılır. Alt ajan reddi sessizdir; `hata.log` dosyasını kirletmez.

Codex sınamaları `node --test codex/codex.test.mjs` ile ayrı çalışır; paket kökündeki `node --test` ise hepsini birlikte çalıştırır. Sınamalar sahte `CODEX_HOME` ve sahte ev klasörü kullanır, gerçek `~/.codex` ve `~/.claude` klasörlerine dokunmaz ve `codex` komutunu çalıştırmaz.

## Google Antigravity (App, CLI ve IDE)

Hafız, Google Antigravity için `PreInvocation` kancası üzerinden çalışır. Konuşma dökümünde yeni bir `CHECKPOINT` kaydı gördüğünde sıkıştırma öncesi kullanıcı mesajlarını, kararları, açık becerileri, görev listesini, değiştirilen dosyaları ve oturumun ilk hedefini geri yükler. Normal turlarda artımlı bayt imleci (`ag-iz.json`) yalnızca eklenen yeni satırlara bakar.

- **Tekrar ayıklama:** Checkpoint özetindeki `# User Requests` bölümünde zaten eksiksiz yer alan uzun kullanıcı istekleri (ek/görsel satırı farkları soyularak) ikinci kez basılmaz.
- **İsteğe bağlı 300K hatırlatması:** Bağlam `uyariEsigi` değerine (varsayılan `300000`) ulaştığında sıkıştırma döngüsü başına bir kez token tüketmeyen bir uyarı bandı gösterir (`0` kapatır). Dil `hafiz-ayar.json` içindeki `dil` (`tr` / `en`) ayarını izler.

### Kurulum ve kaldırma

```sh
node install-antigravity.mjs --kuru   # önizleme
node install-antigravity.mjs          # ~/.gemini/config/hooks.json içine ekler
node uninstall-antigravity.mjs        # yalnız Hafız kaydını kaldırır
```

Ayar dosyası `~/.gemini/hafiz/hafiz-ayar.json`, arşiv klasörü `~/.gemini/hafiz-durum/` konumundadır. Alt ajan oturumları (`rootConversationId` farklıysa) ve geçmiş/çatallanmış checkpoint kayıtları sessizce atlanır; kayıt dosyası yalnızca Antigravity'nin kendi oturum klasörü içinden okunur ve sembolik bağlantılar reddedilir.

## Doğrulama

Paket klasöründe `npm test` çalışır (yalnız paketin kendi sınamalarını koşar). Bağımlılık kurulmaz. Sınamalar kendi geçici ev, konuşma ve kurulum klasörlerini paket klasöründe oluşturup sonunda temizler; gerçek kullanıcı ayarına dokunmaz. İçerik ayıklama, izinler, kuyruk mesajları, büyük kayıtlar, iki dil, saklama sınırları ve kurma/kaldırma birlikte sınanır.

## Lisans

MIT. Hak sahibi: Hafız katkıcıları. Tam metin `LICENSE` dosyasındadır.

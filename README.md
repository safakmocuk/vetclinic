# VetKlinik

Veteriner kliniği için Türkçe hasta kayıt ve takip MVP’si.

## Çalıştırma

Node.js 24 ile depo kökünde:

```sh
npm ci
npm run dev
```

Klinik paneli `/`, örnek hasta sahibi görünümü `/sahip` adresinde. Firebase ayarları olmadan uygulama örnek verilerle açılır. Üretim paketini ve çevrimdışı yeniden açılışı denemek için `npm run build` ardından `npm run preview` çalıştırın. Service worker HTTPS veya localhost üzerinde çalışır. İlk yükleme ve cache hazırlığı için bağlantı gerekir. Ardından tarayıcının kurulum seçeneği ile masaüstüne veya destekleyen mobil cihazlarda ana ekrana eklenebilir. Uygulama verileri aynı tarayıcı profili ve origin altında kalır.

## MVP kapsamı

- Hasta ve sahip bilgisi ekleme, düzenleme, arama, tür filtresi ve CSV dışa aktarma.
- Hasta geçmişinde muayene, aşı ve randevu kayıtları.
- IndexedDB üzerinde kalıcı yerel kayıt ve Firebase için gönderim kuyruğu.
- Kliniğe özel Firebase personel oturumu ve eşitleme adaptörü.
- Hasta sahibine yönelik, sabit örnek kayıtları gösteren mobil uyumlu portal.

## Firebase kurulumu

1. Firebase projesi oluşturun. Authentication altında **Email/Password** sağlayıcısını açın ve bir personel hesabı ekleyin. Firestore veritabanı oluşturun.
2. Firestore konsolunda `clinics/{clinicId}/staff/{uid}` belgesini oluşturun. Aynı `clinicId` değerini uygulama ayarlarında kullanın. Personel üyeliği yönetici tarafından oluşturulur. İstemci bu belgelere yazamaz.
3. `.env.example` dosyasını `.env.local` olarak kopyalayın ve Firebase web uygulaması ayarlarını girin. Firebase istemci yapılandırmasına sunucu kimlik bilgisi eklemeyin.
4. `npm run build` çalıştırın. Firebase CLI ile proje ayarını seçtikten sonra `firebase deploy --only firestore:rules,hosting --project PROJE_ID` komutu kuralları ve web paketini yayımlar.
5. Klinik personeli olarak çevrimiçi giriş yapın. İkinci bir yetkili tarayıcıdan aynı kliniğe girerek çevrimdışı oluşturulan kaydın bağlantı gelince iki tarafta da göründüğünü kontrol edin.

## Senkronizasyon

Kayıt ve gönderim durumu aynı IndexedDB yazımında saklanır. Firebase etkinse açılışta, bağlantı geri geldiğinde, kayıt sonrasında ve uygulama açıkken 30 saniyede bir eşitleme denenir. Her olayın benzersiz belge kimliği bulunur. Firestore işlemi belge daha önce oluşturulduysa yeniden yazmadan başarıyla sonuçlanır. Onaylanan olay yerel kuyruktan çıkar. Personel yalnızca üye olduğu kliniğin olaylarına ulaşabilir. Yerel çalışma alanı klinik ve kullanıcı kimliğine göre bölümlenir. Demo kayıtları ayrı çalışma alanında kalır.

MVP küçük kayıt hacmi için her eşitlemede klinik olay kümesini indirir. Hasta düzenlemelerinde istemci zamanı ve olay kimliği sıralaması en son görünen kaydı belirler. Cihaz saati farklıysa sonuç kullanıcı beklentisinden sapabilir. Muayene, aşı ve randevu eklemeleri ayrı olaylardır. Ayrıntılı yol haritası [PROJE.md](PROJE.md) dosyasında.

## Klinik modülleri

`src/core/ClinicShell.tsx` ortak menüyü, oturum görünümünü, yerel yazma ve eşitleme akışını yönetir. Modüller `src/modules/` altında kendi ekran ve iş mantığıyla yer alır. Yeni bir ekran eklemek için `ClinicModule` sözleşmesini kullanın ve modülü `src/modules/index.ts` listesine kaydedin. Kalıcı veri ekleyen modüller olay tipini ve Firestore doğrulama kuralını da tanımlar. Örnek veriler modülün `demoEvents` alanında tutulur.

**Stok yönetimi** ürün tanımı, başlangıç miktarı, alt limit, ürün arama, stok giriş ve çıkışı ve hareket geçmişini destekler. Miktarlar tam sayı olarak ürünün kendi biriminde tutulur. Giriş ve çıkışlar ayrı kayıtlardır; farklı cihazlardan gelen hareketler birbirinin üzerine yazılmaz. Çıkış formu cihazın güncel gördüğü bakiyeyi aşan işlemi engeller. Birbirinden habersiz iki çevrimdışı cihaz aynı stoğu kullanırsa, eşitleme sonrasında negatif stok **Sayım gerekli** olarak işaretlenir. Parti ve son kullanma tarihi takibi ile klinik kayıttan otomatik stok düşümü yol haritasındadır.

## Aşı hatırlatmalarını açma

Klinik panelinde **Aşı hatırlatmaları → Yeni hatırlatma** üzerinden hasta, aşı tarihi, gönderim tarihi ve kanal seçilir. E-posta adresi, sahibin onayıyla girilir. Mobil kanal için klinik **Sahip bağlantısı** üzerinden ilgili kişiye özel bağlantıyı verir. E-posta da aynı bağlantıyı içerir. Bağlantıya sahip kişi bu hatırlatmanın tercihini değiştirebilir, bu nedenle herkese açık paylaşmayın. Bildirim ekranı klinik verilerine erişim vermez.

Gönderim için Firebase projesinde Cloud Functions ve Cloud Scheduler etkin olmalı. Sunucu Resend doğrulanmış gönderen adresi ve Web Push VAPID anahtar çifti kullanır. Firebase CLI ile:

```sh
cd functions
npm ci
npx web-push generate-vapid-keys
cd ..
firebase functions:secrets:set RESEND_API_KEY --project PROJE_ID
firebase functions:secrets:set WEB_PUSH_PRIVATE_KEY --project PROJE_ID
```

- `functions/.env.PROJE_ID` içinde `WEB_PUSH_PUBLIC_KEY`, `REMINDER_FROM_EMAIL` ve `REMINDER_APP_ORIGIN` ayarlayın. Son değer uygulamanın HTTPS adresidir. Ortam dosyalarını Git'e eklemeyin.
- Kök `.env.local` dosyasına aynı açık anahtarı `VITE_WEB_PUSH_PUBLIC_KEY` olarak ekleyin. Özel anahtar Cloud Functions secret deposunda kalır.
- `npm run build` sonrasında `firebase deploy --only functions,firestore:rules,hosting --project PROJE_ID` ile yayınlayın. Açık istemcileri yenileyin.

Hatırlatmalar seçilen gün İstanbul saatiyle 09.00'dan itibaren beş dakikada bir çalışan sunucu göreviyle ele alınır. Sonradan eşitlenen kayıt aşı günü bitmediyse sonraki görevde işlenebilir. Mobil gönderim için kullanıcı, bağlantıyı telefonda açıp izin vermelidir. iPhone ve iPad'de iOS/iPadOS 16.4 ve üzeri ile ana ekrana eklenmiş web uygulaması gerekir. Gerekirse davet bağlantısını ana ekran uygulamasının **Sahip portalı → Hatırlatma bağlantısı** alanına yapıştırın. **Gönderimleri durdur** seçeneği o hatırlatmanın sıradaki iki kanalını kapatır. Sağlayıcıya teslim edilmiş mesaj geri çağrılamaz. Her hatırlatma tek bir mobil cihaz aboneliği tutar.

## Çoklu hayvan ve bakım takvimi

**Hasta sahipleri** ekranındaki bir sahibi açarak hayvanlarını ayrı kartlarda görebilirsiniz. Bu ekrandan aynı sahibe hayvan eklenebilir. Eski kayıtlar korunur. Aynı kişiye ait eski iki kayıt, bir hayvanı düzenlerken **Mevcut hasta sahibi** alanından doğru sahip seçilerek bağlanır. İsim veya telefon benzerliği otomatik birleştirme yapmaz. Yaş, girilmişse doğum tarihinden hesaplanır.

**Bakım takvimi** aşı, iç parazit ve dış parazit için planlanan tarihleri gösterir. Hasta dosyasındaki **Klinik kayıt** üzerinden kaydedilen uygulanmış işlemler ilgili günün detayında listelenir. İstenirse planlanan işleme mobil ve e-posta hatırlatması eklenir. Önceki aşı hatırlatmaları aynı gönderim altyapısını kullanmaya devam eder. Parazit bildirimlerini sunucudan göndermek için güncel Firestore kuralları, Cloud Functions ve web paketi birlikte yayınlanmalıdır.

## Firebase bağlantısı olmadan doğrulama

GitHub Actions her push ve pull request için istemci derlemesini, Functions modülünün yüklenmesini ve çevrimdışı Chromium testini çalıştırır. Aynı kontrolleri depo kökünde çalıştırmak için:

```sh
npm ci
npm ci --prefix functions
npm run build
npm run check:functions
npx playwright-core install chromium
npm run test:smoke
```

Kurulu Chromium kullanmak için `CHROMIUM_EXECUTABLE` değişkenini tarayıcının tam yoluna ayarlayın.

## Klinik iş akışları

- **Klinik dosya.** Yapılandırılmış muayene, alerji uyarıları, kilo geçmişi, reçete, tetkik istemi ve sonuç kaydı. Reçete tesliminde seçilen ürün ve partiden çıkış yapılır. PDF, PNG ve JPEG ekleri çevrimdışı da eklenebilir. Dosya sınırı 200 KB'dir. Aşı karnesi hasta detayından yazdırılabilir veya PDF olarak kaydedilebilir.
- **Randevular.** Gün ve hafta görünümü, hekim filtresi, oda ve hekim çakışması, haftalık tekrar, kapalı zaman ve randevusuz kabul. Günlük kabul panosu planlandı, geldi, muayenede ve tamamlandı durumlarını gösterir. Aşı hatırlatmaları ekranından randevuya hatırlatma eklenebilir. Tarihi değiştirilen randevu için yeni hatırlatma planlanır. Sunucu eski tarihe bağlı gönderimi iptal eder.
- **Hizmet ve tahsilat.** TL fiyatlı hizmet kataloğu, çok satırlı teklif, hizmet dökümü, kısmi tahsilat ve gider kaydı. Teklif ve hizmet dökümü yazdırılabilir. Resmî e-belge ve çevrimiçi ödeme için harici sağlayıcı bağlantısı gereklidir.
- **Stok.** Tedarikçi, parti, son kullanma tarihi ile giriş ve çıkış. Reçete teslim ekranı süresi dolmuş partileri sunmaz. Çevrimdışı cihazlar arasında çakışma oluşursa stok bakiyesi ve randevu görünümleri uyarı verir.
- **Raporlar.** Aylık tahsilat, gider, randevu, tamamlanan işlem ve iptaller. Hekim bazında sonuçları CSV olarak dışa aktarın.

### Sahip hesabı ve personel erişimi

Firebase Auth Email/Password etkin olmalı. İlk yönetici için Firestore'da clinics/{clinicId}/staff/{uid} belgesine role alanı olarak admin yazın. Mevcut rol alanı olmayan üyeler eski personel davranışıyla çalışır. Yönetici **Personel ve denetim** ekranında Firebase UID üzerinden ekip rollerini ve son 100 denetim kaydını yönetebilir. Roller yazma yetkisini sınırlar. Klinik ekibinin okuma erişimi klinik üyeliği kapsamındadır. Cihaz çevrimdışıyken son doğrulanan rol kullanılır.

**Sahip erişimi ve mesajlar** ekranı, bir hasta için yedi gün geçerli tek kullanımlık davet üretir. Daveti alan kişi hesabındaki e-postayı doğruladıktan sonra paylaşılan hasta özetini açabilir. Klinik, aşı tarihlerini ayrıca seçerek paylaşabilir ve erişimi kapatabilir. Sahip mesaj veya randevu talebi iletebilir. Randevu talebi klinik ekibi tarafından değerlendirilir. Bu akışın Firebase Functions, Auth ve Firestore ile çevrimiçi çalışması gerekir.

### Dışarıdan rapor okuma

**clinicMonthlyReport**, Firebase Functions callable protokolünde yönetici hesabıyla erişilebilen bir rapor uç noktasıdır. clinicId ve month alanları gönderilir. Ay biçimi YYYY-AA'dır. Yanıt tahsilat ve gideri kuruş cinsinden, randevu sonuçlarını adet olarak verir. Firebase ID belirteci ve klinikte admin üyeliği gerekir. Dağıtımda firestore:indexes hedefini de yayımlayın. Rapor, 2.000 aylık mali hareket veya 5.000 randevu olayını aşan sorguyu açık hatayla durdurur.

Bulut pilotunda kuralları, rol ayrımını, iki farklı sahip hesabıyla veri izolasyonunu ve gerçek e-posta ile mobil bildirim teslimini test edin. Çevrimdışı klinik iş akışları npm run test:smoke ile çalıştırılır.

## GitHub Pages demo

GitHub Actions'taki **Deploy demo to GitHub Pages** iş akışı, uygulamanın Firebase gerektirmeyen demo sürümünü `/vetclinic/` altında yayımlar. Depo ayarlarında **Settings → Pages → Build and deployment → Source** alanından **GitHub Actions** seçilir. Ardından **Actions → Deploy demo to GitHub Pages → Run workflow** çalıştırılabilir. Dağıtım adresi başarılı çalışmanın **github-pages** ortamında görünür.

Bu sunum statik demo verisi ve tarayıcıdaki yerel kayıtlarla çalışır. Firebase Auth, Firestore eşitlemesi ve sunucu bildirimleri ayrı Firebase dağıtımıyla etkinleşir.

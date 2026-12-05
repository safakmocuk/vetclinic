# VetKlinik proje planı

## İncelenen örnekler

- [VetManager](https://github.com/mtenrero/vetManager) müşteri, hayvan, randevu ve tanı kayıtlarını bir klinik iş akışında topluyor.
- [VetPet](https://github.com/juanmcortez/vetpet) hayvan kaydı ile randevu almayı birlikte ele alıyor.
- [Vet Pet Office](https://github.com/BuddiePowell/vet-pet-office) hasta sahibi ile hayvanı eşleştirmeye odaklanıyor.
- [Firebase JavaScript SDK](https://github.com/firebase/firebase-js-sdk/blob/main/packages/firestore/src/api/cache_config.ts) web için kalıcı yerel önbellek seçenekleri sunuyor. MVP klinik kayıtları, kuyruk durumu ve demo verisini açıkça yönetebilmek için ayrı IndexedDB deposu kullanıyor.

## Önerilen altyapı

| Alan | Seçim | Gerekçe |
| --- | --- | --- |
| Klinik web | React, TypeScript, Vite, Firebase Hosting | Tek kod tabanı ve hızlı statik dağıtım. Firebase SDK gerektiğinde dinamik yüklenir. |
| Klinik masaüstü | Kurulabilir PWA, Service Worker, IndexedDB | Aynı arayüz tarayıcıdan kurulabilir ve ilk başarılı yüklemeden sonra internet yokken açılabilir. |
| Hasta sahibi mobil | İlk aşamada mobil PWA, mağaza ve push gerektiğinde Expo / React Native | Önce mobil tarayıcıdan erişim sağlanır. Mağaza sürümü gerektiğinde TypeScript veri modeli ve doğrulama paylaşılabilir. |
| Bulut | Firebase Authentication, Firestore, Cloud Functions | Rol ve klinik kapsamı, bulut eşitlemesi ve sunucu denetimli sahip paylaşımı. |
| Masaüstü dağıtımı | Gerektiğinde Tauri + SQLite | Tarayıcı profili dışında yönetilen kurulum, şifreleme, yerel yedek ve geri yükleme ihtiyacı varsa değerlendirilir. |

## Teslimat adımları

1. **Klinik çekirdeği.** Hasta ve sahip bilgisi, klinik geçmişi, arama ve çevrimdışı çalışmayı doğrula. Bu aşamada sahip ekranı örnek verilerle gösterilir.
2. **Firebase pilotu.** Yetkili iki cihazda bağlantı kesintisi, tekrar gönderim ve oturum kaybı senaryolarını test et. Firestore Emulator Suite ile klinikler arası erişim ve yetkisiz yazma testleri ekle. Sunucu sıralı imleç ile artımlı indirmeye, revizyon numarasıyla çakışma tespiti ve kullanıcıya alan bazında çözüm sunmaya geç. Kayıt onayı gecikmesini ve bekleyen işlem sayısını ölç.
3. **Sahip erişimi.** Sahip kimliğini doğrulanmış bir davet ile hasta kaydına bağla. Cloud Functions ile sadece paylaşılması onaylanan alanlardan salt okunur sahip özeti oluştur. Sahip hesabı sadece kendisine bağlanan kayıtları görebilsin. Ardından randevu talebi ve hatırlatma ekle.
4. **Canlı kullanım.** Saklama süreleri, rol yönetimi ve denetim geçmişini belirle. Yedekleme ve geri yüklemeyi dene. Paylaşılan masaüstlerinde yerel oturumu ve cihazdaki veriyi koru. Tarayıcı deposu silindiğinde bekleyen çevrimdışı kayıtların kaybolması ihtimalini, gerçek kayıt kullanımı öncesi yedekleme veya şifreli SQLite tasarımıyla ele al.

Performans için kayıtları klinik ve hasta kimliğiyle sorgula, listeyi sayfala ve sahip portalına klinik olay akışını indirme. Pilot hedefi çevrimdışı kaydı cihazda anında görünür kılmak ve bağlantı geri geldiğinde sıradaki eşitleme döngüsünde diğer yetkili cihazlara ulaştırmak.

## Ek klinik modülleri

| Modül | Kapsam | Durum |
| --- | --- | --- |
| Stok yönetimi | Aşı, ilaç ve sarf ürünleri, giriş ve çıkış geçmişi, düşük stok eşiği | MVP'de |
| Laboratuvar ve görüntüleme | Test takibi, sonuç ve dosya ekleme, klinik geçmişiyle ilişkilendirme | Planlandı |
| Tahsilat ve hizmet kataloğu | Fiyat listesi, hasta bazında tahsilat ve bakiye | Planlandı |
| Hatırlatmalar | Aşı zamanı, e-posta ve mobil bildirim tercihleri. Randevu hatırlatmaları sonraki aşamada | Aşı hatırlatması MVP’de |

Stok yönetiminin bir sonraki adımı parti ve son kullanma tarihi takibidir. Klinik kayıttan otomatik stok düşümü için kullanılacak ürünün, partinin ve miktarın işlem sırasında açıkça seçilmesi gerekir.

## Genişletilmiş MVP

Klinik dosya, reçete teslimi, tetkik, belge, aşı karnesi, randevu ve kabul, hizmet dökümü ve tahsilat, parti bazlı stok, rapor, sahip daveti ve denetim ekranları eklendi. Canlı pilot için Firebase bağlantısı, erişim kurallarının Emulator Suite senaryoları ve gerçek e-posta ile mobil gönderimin doğrulanması gerekiyor. Resmî e-belge, ödeme sağlayıcısı, harici laboratuvar, SMS ve dış sistem webhook'ları için sağlayıcı ve iş akışı seçimi açık.

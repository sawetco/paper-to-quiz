# Paper to Quiz

**Türkçe** · [English](../README.md)

[![Son sürüm](https://img.shields.io/github/v/release/sawetco/paper-to-quiz?label=s%C3%BCr%C3%BCm)](https://github.com/sawetco/paper-to-quiz/releases/latest)
[![Kalite](https://github.com/sawetco/paper-to-quiz/actions/workflows/quality.yml/badge.svg)](https://github.com/sawetco/paper-to-quiz/actions/workflows/quality.yml)
[![Lisans: GPL v2 veya sonrası](https://img.shields.io/badge/lisans-GPL--2.0--or--later-blue.svg)](LICENSE)

Elinizde zaten PDF olarak hazırlanmış bir sınav veya çalışma kâğıdı varsa aynı
soruları WordPress'e tek tek girmek pek mantıklı değil. Paper to Quiz, PDF'teki
soruları doğrudan seçip çevrim içi test veya sınav olarak yayımlamanızı sağlar.

OCR kullanmaz. Bu sayede formüller, tablolar, şekiller ve cevap seçenekleri
bozulmadan, PDF'te nasıl görünüyorsa o şekilde kalır.

## İlk kurulum ve düzenleme

**Sınavlar** ekranında isteğe bağlı kurulumu başlatın. Yalnızca gereken sınıf
ve dersleri ayrı adımlarda seçin. Kendi adlarınızı virgülle veya satır sonuyla
ayırarak ekleyin ve **Seçtiklerimi oluştur** düğmesine basın. **Sınav oluşturmayı öğret**
ile örnek üzerinden ilerleyebilirsiniz. Test veya sınav hazırlarken **Eğitimi
tekrar göster** seçeneği formunuzu korur. Örnek bilgiler kaydedilmez.

Kendi sınavınızı yayımladıktan sonra **Sayfaya veya yazıya ekle** bölümünde
**Kısa kodu kopyala** seçeneğini kullanın. Yeni ya da mevcut bir sayfa veya
yazıya Kısa kod bloğu ekleyip kodu yapıştırın. Sayfayı veya yazıyı yayımlayın
ya da güncelleyin ve bağlantısını öğrencilere gönderin.

Başlık ve açıklamayı düzenlemek veya henüz gelmemiş bir sonuç açıklama saatini
başka bir gelecek saate almak puanları ve sıralamayı korur. Bu işlem kapanmış
sınavı açmaz. Sorular veya puanlar değişirse yeni katılımcılar ayrı grupta
değerlendirilir. Yeni sürümü aynı bağlantıda yayımlamadan önce değişen
alanları kontrol edin. Eski bağlantı ve katılımcı listesi korunsun istiyorsanız
**Ayrı taslak olarak kaydet** seçeneğini kullanın. PDF, sorular ve düzenlemeler
yeni taslağa aktarılır. Hazır olduğunuzda ayrıca yayımlayıp paylaşabilirsiniz.

## Neler yapabilirsiniz?

- PDF sayfasında istediğiniz alanı seçerek soru oluşturabilirsiniz.
- Her soruya ders, doğru cevap ve puan ekleyebilirsiniz.
- Çalışmanızı test veya sınav olarak hazırlayabilirsiniz.
- Sınavlara başlangıç ve bitiş tarihi, üyelik şartı ve deneme sınırı
  koyabilirsiniz.
- Ders bazında puanları, sonuç belgelerini ve sıralamaları görüntüleyebilirsiniz.
- Sonuçları WordPress'in e-posta sistemi üzerinden gönderebilirsiniz.
- Kısa kodla test veya sınavı bir WordPress sayfasına ya da yazısına ekleyebilirsiniz.

Kaynak PDF'ler ve soru görselleri özel alanda şifreli olarak saklanır. Öğrenci
ekranı da WordPress temasının stillerinden etkilenmeyecek şekilde yalıtılmıştır.
Eklenti geliştiriciye kullanım verisi veya telemetri göndermez.

Mevcut bir site güncellendiğinde eski şifreli katılımcı kayıtları ve dosyalar
küçük arka plan paketleriyle otomatik olarak yeni biçime geçirilir. Yeni
kayıtlar güncel PTQ2 biçimini kullanır; geçiş tamamlanana kadar eski biçim
okunabilir kalır. Ayarlar sayfası yalnızca güvenli geçiş durumunu gösterir;
anahtarlar veya katılımcı verileri gösterilmez.

## Nasıl kullanılır?

1. Sınav veya çalışma kâğıdı PDF'ini yükleyin.
2. Soruları PDF sayfası üzerinde tek tek seçin.
3. Doğru cevapları, dersleri ve puanları belirleyin.
4. Ayarları tamamlayıp testi veya sınavı Paper to Quiz içinde yayımlayın.
5. İlk yayında **Sayfaya veya yazıya ekle** bölümünden kısa kodu kopyalayın. Daha sonra test veya sınav listesinde **Kısa kodu kopyala** seçeneğini kullanın.
6. WordPress’te mevcut bir sayfayı veya yazıyı açın ya da yenisini oluşturun. **Kısa kod** bloğu ekleyip kodu yapıştırın.
7. Sayfayı veya yazıyı yayımlayın ya da güncelleyin ve bağlantısını öğrencilerinizle paylaşın. Paper to Quiz içeriği otomatik olarak değiştirmez.

## Test mi, sınav mı?

| Test                                 | Sınav                                   |
| ------------------------------------ | --------------------------------------- |
| Herkese açık ve süresizdir           | Belirli tarihler arasında açık olabilir |
| İstendiği kadar tekrar edilebilir    | Tek denemeyle sınırlandırılabilir       |
| Sıralama içermez                     | Üye ve misafir sıralaması kullanılabilir           |
| Pratik ve konu tekrarı için uygundur | Kontrollü değerlendirme için uygundur   |

## Sınav sıralaması

Tekrarlanamayan sınavlarda **Sıralamayı etkinleştir** seçeneği, herkese açık ve
üyelere açık erişimde kullanılabilir. Genel ve ders sıralaması; puan azalan,
süre artan, teslim zamanı artan sırayla hesaplanır. Üç değer de aynıysa sıra
paylaşılır. Misafirler katılım bazında sıralanır; kişi başına kesin tek katılım
garantisi verilmez.

**Katılımcı listesini göster** ayrıca seçilir ve varsayılan olarak kapalıdır.
Sınav bitip varsa sonuç açıklama zamanı geldiğinde maskeli ad (Ahmet M. Y.),
puan ve süre yayımlanır. Herkese açık sınav listesini tüm ziyaretçiler;
üyelere açık sınav listesini mevcut erişim kontrollerinden geçen üyeler görebilir.
Arama yalnızca görünen maskeli ad üzerinde çalışır. Tam kimlik bilgileri şifreli
kalır; maskeli ad ve arama karşılığı açık metin olarak saklanır.

Geçmiş misafir sonuçları yeniden sıralanmaz ve mevcut sınavların listesi
kendiliğinden açılmaz. Anonimleştirme ve saklama süresi temizliği, sıralama
kimliğini de kaldırır. Sorun halinde şema 1.1.0 ve misafir verileri korunarak
listeyi kapatan bir düzeltme sürümü kullanılmalıdır; eski şemaya dönülmemelidir.

## Kurulum

Paper to Quiz'i WordPress üzerinden kurup güncellemek için **Eklentiler → Yeni
Eklenti Ekle** bölümünde **Paper to Quiz** araması yapın veya [resmî
WordPress.org eklenti dizinini](https://wordpress.org/plugins/paper-to-quiz/)
kullanın.

Manuel kurulum için [en güncel GitHub sürümündeki](https://github.com/sawetco/paper-to-quiz/releases/latest)
kurulabilir `paper-to-quiz.zip` dosyasını indirin. WordPress yönetim panelinde
**Eklentiler → Yeni Eklenti Ekle → Eklenti Yükle** yolunu izleyin, ZIP dosyasını
yükleyin ve Paper to Quiz'i etkinleştirin.

### Şifreleme anahtarı hakkında

Ekstra bir şifreleme anahtarı oluşturmanız gerekmez. Paper to Quiz ihtiyaç
duyduğu anahtarı güvenli şekilde otomatik oluşturur ve WordPress veritabanında
saklar. Çoğu kurulum için yapılması gereken başka bir işlem yoktur.

Anahtarı veritabanından ayrı yönetmek isteyen ileri düzey kullanıcılar,
**henüz herhangi bir PDF yüklemeden önce** `wp-config.php` dosyasına isteğe bağlı
olarak şu sabiti ekleyebilir:

```php
define('PAPER_TO_QUIZ_PRIVATE_STORAGE_KEY', 'en-az-32-baytlik-rastgele-ve-gizli-bir-deger');
```

Bu yöntem kullanılırsa değer güvenli bir yerde yedeklenmeli ve daha sonra
değiştirilmemelidir. Otomatik anahtarla daha önce dosya oluşturulmuş bir sitede
sonradan bu sabiti eklemek veya kullanılan anahtarı değiştirmek mevcut şifreli
dosyaları okunamaz hâle getirebilir.

WordPress salt değerlerinin değişmesi PTQ2 verilerini etkilemez. Güncelleme
sırasında PTQ1 kayıtları açıkça sürümlendirilmiş eski türetme yöntemiyle okunur
ve PTQ2 olarak yeniden yazılır. Geçiş arka planda çalışır ve kesinti sonrasında
güvenle kaldığı yerden devam eder. Geçiş Ayarlar sayfasında tamamlandı olarak
görünene kadar WordPress salt değerlerini değiştirmeyin; bekleyen PTQ1 kayıtları
ilk salt değerine ihtiyaç duyar.

Eklentiyi etkisizleştirmek verileri silmez. Kalıcı temizlik yalnızca yönetici,
eklentiyi silmeden önce Tehlikeli Bölge'den açıkça izin verirse çalışır.

## Gereksinimler

- WordPress 6.8 veya üzeri
- PHP 8.1 veya üzeri
- Yalnızca geliştirme için Node.js 26 (veya 24.x serisinde 24.18+) ve npm 11.16+

## Güvenlik ve gizlilik

Sınav ayarlarına göre etkinleştirilen katılımcı bilgileri, cevaplar, süre ve
puan kaydedilebilir. Paper to Quiz, istek sayısını sınırlamak için IP adresinden
geçici anahtarlar üretir. Deneme kayıtlarına IP adresi veya tarayıcı bilgisi
yazmaz. WordPress'in kişisel veri dışa aktarma ve silme araçları desteklenir.

Bir güvenlik açığı bulursanız lütfen [SECURITY.md](SECURITY.md) dosyasındaki
yöntemi kullanarak özel olarak bildirin. Gerçek kullanıcı verilerini,
veritabanı yedeklerini, PDF'leri veya şifreleme anahtarlarını herkese açık sorun
kayıtlarına eklemeyin.

## Geliştirme

```sh
npm ci
npm run lint:js
npm run lint:css
npx tsc --noEmit
npm run test:unit -- --runInBand
npm run build
npm run check:build-portability
npm run plugin-zip
```

Yerel entegrasyon testlerini çalıştırmak için:

```sh
npm run test:integration
```

Bu testleri canlı bir sitede veya gerçek verilerle çalıştırmayın. Katkıda
bulunmak isterseniz [CONTRIBUTING.md](CONTRIBUTING.md) dosyasına göz atabilirsiniz.
Projenin teknik çalışma kuralları [AGENTS.md](AGENTS.md) içinde yer alır.

## Lisans

Paper to Quiz, GNU Genel Kamu Lisansı sürüm 2 veya sonrası koşullarıyla sunulan
özgür bir yazılımdır. Ayrıntılar için [LICENSE](LICENSE) dosyasına bakabilirsiniz.

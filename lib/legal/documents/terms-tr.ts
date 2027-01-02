import {
  GOVERNING_LAW,
  LEGAL_ENTITY,
  LEGAL_OPERATIONAL_ADDRESS,
  LEGAL_URL,
  PAYMENT_BUYER_TERMS_URL,
  PAYMENT_PRIVACY_URL,
  PAYMENT_CUSTOMER_PORTAL_URL,
  PRIVACY_EMAIL,
  PRIVACY_PATH,
  REFUND_PATH,
  SUPPORT_EMAIL,
  TERMS_VERSION,
  VENUE,
} from "@/lib/legal/constants";
import type { LegalDocument } from "./types";

export const TERMS_DOCUMENT_TR: LegalDocument = {
  title: "Kullanım Koşulları",
  subtitle: `Son güncelleme: 29 Aralık 2026 · Sürüm ${TERMS_VERSION} · İngilizce metin esas alınır`,
  intro: `Bu Kullanım Koşulları ("Koşullar"), abonelik tabanlı bir fitness ve wellness teknoloji hizmeti olan Kaify Ai (${LEGAL_URL}) kullanımınız için sizinle ${LEGAL_ENTITY} arasında bağlayıcı bir sözleşme oluşturur. Hesap oluşturarak, kabul ederek veya Kaify Ai'ı kullanarak bu Koşulları kabul etmiş olursunuz. Verilerinizi nasıl kullandığımızı Gizlilik Politikamız açıklar. Kabul etmiyorsanız Kaify Ai'ı kullanmayın. Bu Türkçe metin kolaylık içindir; zorunlu yerel dil kurallarının geçerli olduğu durumlar dışında İngilizce metin esas alınır.`,
  sections: [
    {
      id: "parties",
      title: "1. Taraflar ve bireylerin korunması",
      blocks: [
        {
          type: "p",
          text: `Sözleşme tarafı, Kaify Ai'ı ${LEGAL_URL} adresinde işleten ${LEGAL_ENTITY}'dır. İş adresi: ${LEGAL_OPERATIONAL_ADDRESS}. İletişim: ${SUPPORT_EMAIL}.`,
        },
        {
          type: "p",
          text: "Yasanın izin verdiği azami ölçüde: (a) bu sözleşme yalnızca siz ile Kaify Ai'ı işleten tüzel kişi arasındadır; (b) hiçbir kurucu, yönetici, yetkili, çalışan, yüklenici, yatırımcı, pay sahibi, bağlı kuruluş veya lisans veren bu Koşulların bireysel tarafı değildir; ve (c) Kaify Ai ile ilgili talepler, yürürlükteki hukukun böyle bir sınırlamaya izin vermediği durumlar dışında, korunan kişilere değil işleten tüzel kişiye yöneltilmelidir.",
        },
        {
          type: "p",
          text: "Creem (Armitage Labs OÜ tarafından işletilen, Kayıtlı Satıcı / Merchant of Record olarak hareket eden ödeme sağlayıcısı) planlarımızı satar ve bu ödemeleri yürütür. Mobil uygulama içinde alınan gem paketlerini App Store veya Google Play satar. Bunların hiçbiri Kaify Ai'ın fitness içeriğinin, AI koçlarının veya ürün işlevselliğinin sağlayıcısı değildir.",
        },
      ],
    },
    {
      id: "eligibility",
      title: "2. Uygunluk ve yaş (16+)",
      blocks: [
        {
          type: "p",
          text: "16 yaşından küçük hiç kimse hesap oluşturamaz veya Kaify Ai'ı kullanamaz. Kayıt olarak en az 16 yaşında olduğunuzu ve verdiğiniz bilgilerin doğru olduğunu beyan edersiniz.",
        },
        {
          type: "p",
          text: "16 veya 17 yaşındaysanız ve bulunduğunuz yerde yasal erginlik yaşına ulaşmadıysanız, bir ebeveyn veya yasal vasinin bu Koşulları ve Gizlilik Politikasını incelediğini ve kullanımınıza izin verdiğini beyan edersiniz. Kaify Ai, makul ölçüde gerekli olduğunda yaş veya vasi doğrulaması isteyebilir; reşit olmadığınıza veya gerekli yetkiye sahip olmadığınıza makul ölçüde inanırsa hesabı askıya alabilir veya silebilir.",
        },
        {
          type: "p",
          text: "Bir küçüğün kullanımına izin veren ebeveyn veya vasi, yasanın izin verdiği ölçüde bu kullanımı denetlemekten sorumludur. Kaify Ai, 16 veya 17 yaşındaki her kullanıcının yetişkin olduğunu iddia etmez.",
        },
      ],
    },
    {
      id: "contract-formation",
      title: "3. Sözleşmenin kurulması ve elektronik kabul",
      blocks: [
        {
          type: "p",
          text: "Hesap oluşturup bu Koşulları kabul ettiğinizde (onay kutusu veya eşdeğer kontrol dahil) Kaify Ai ile sözleşme kurarsınız. Sitemizden plan satın almanız ayrıca Creem'in Alıcı Koşulları kapsamında Creem ile bir ödeme işlemi oluşturur. Kabulün elektronik kayıtları (sürüm, zaman damgası ve ilgili deliller) Gizlilik Politikamızda açıklandığı şekilde saklanabilir.",
        },
      ],
    },
    {
      id: "service",
      title: "4. Hizmetin tanımı",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai; AI destekli sanal koçlar (Alex, Maya, Leo ve Kai dahil), seriler, analizler, isteğe bağlı yemek ve fizik fotoğraf analizi, programlar ve ilgili özellikler sunan bir fitness ve genel wellness teknoloji hizmetidir. Sonuçlar kişiden kişiye değişir. Kaify Ai belirli bir kilo, vücut kompozisyonu, güç, performans, sağlık, gelir veya yaşam tarzı sonucu vaat etmez.",
        },
        {
          type: "p",
          text: "Öneriler, eksik veya hatalı olabilecek verdiğiniz bilgilere bağlıdır. Muhakeme yürütmeli ve faaliyetleri durumunuza ve ortamınıza göre uyarlamalısınız. Erişim uyumlu cihazlar, tarayıcılar, internet bağlantısı ve üçüncü taraf hizmetler gerektirebilir.",
        },
        {
          type: "p",
          text: "Kaify Ai özellikler, planlar, içerik veya teknik gereksinimleri ekleyebilir, kaldırabilir, değiştirebilir, yerine koyabilir veya sonlandırabilir. Beta veya deneysel özellikler eksik, hatalı olabilir veya zorunlu hukukun ötesinde sorumluluk doğurmaksızın geri çekilebilir.",
        },
      ],
    },
    {
      id: "medical",
      title: "5. Tıbbi ve fiziksel aktivite feragati",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai bir sağlık hizmeti sağlayıcısı, tıp profesyoneli, acil durum hizmeti, sigortacı veya tıbbi cihaz değildir. Kaify Ai tıbbi teşhis, tedavi, reçete, fizyoterapi, acil bakım veya kişiselleştirilmiş tıbbi tavsiye sunmaz. İçerik yalnızca genel bilgilendirme, eğitim, fitness ve wellness amaçlıdır; hekim veya diğer nitelikli bir profesyonelin yerine geçmez.",
        },
        {
          type: "p",
          text: "Tıbbi durumunuz, yaralanmanız, gebeliğiniz, belirtileriniz, ilaçlarınız, engeliniz varsa veya emin değilseniz katılmadan önce profesyonel tavsiye alın. Ağrı, baş dönmesi, baygınlık, göğüs rahatsızlığı, nefes alma güçlüğü veya diğer endişe verici belirtiler yaşarsanız aktiviteyi bırakın ve uygun yardım alın. Acil durumlarda yerel acil servisleri (örneğin 112 veya 911) arayın — Kaify Ai'ı kullanmayın.",
        },
        {
          type: "ul",
          items: [
            "Güvenli ortam, ekipman, yoğunluk, form ve aktivite seviyesini seçmek sizin sorumluluğunuzdadır.",
            "Egzersiz, beslenme değişiklikleri, oruç, takviyeler ve fiziksel aktivite doğası gereği risk içerir.",
            "Yasanın izin verdiği ölçüde, gerçekleştirmeyi seçtiğiniz faaliyetlerin doğasında bulunan olağan riskleri gönüllü olarak üstlenirsiniz.",
            "Kaify Ai fiziksel durumunuzu veya çevrenizi gerçek zamanlı izleyemez.",
            "Bu Koşullardaki hiçbir hüküm yasal olarak hariç tutulamayacak sorumluluğu ortadan kaldırmaz.",
          ],
        },
        {
          type: "p",
          text: "Bu sitede ayrıca özel bir Tıbbi ve Fitness Feragati yayımlanır; kısa uyarılar onboarding ve ilgili ürün akışlarında görünür.",
        },
      ],
    },
    {
      id: "ai",
      title: "6. AI tarafından üretilen içerik",
      blocks: [
        {
          type: "p",
          text: "Koçlar insan değil, yapay zekâdır. Kaify Ai; yanıtlar, planlar ve analizler üretmek için başka şirketlerin yapay zekâ modellerini kullanır. AI çıktıları eksik, hatalı, güncel olmayan, güvensiz veya sizin için uygunsuz olabilir. Ürün açıkça aksi yönde belirtmedikçe çıktılar bir sağlık profesyoneli tarafından incelenmez. Kaify Ai, bu üçüncü taraf modeller üzerine kurulmuş bağımsız bir üründür; hiçbir yapay zekâ model sağlayıcısıyla bağlantılı değildir ve bunlar tarafından onaylanmamış ya da desteklenmemektedir.",
        },
        {
          type: "ul",
          items: [
            "Harekete geçmeden önce önerileri bağımsız olarak değerlendirmelisiniz.",
            "Acil durumlar, teşhis, ilaç veya tedavi için AI çıktısına güvenmeyin.",
            "Kaify Ai AI çıktısının kullanılabilirliğini, doğruluğunu, benzersizliğini veya uygunluğunu garanti etmez.",
            "Kaify Ai güvenlik, kötüye kullanımın önlenmesi veya yasal nedenlerle istemleri ve çıktıları kısıtlayabilir.",
            "Üçüncü taraf haklarını ihlal eden veya sağlama yetkiniz olmayan girdiler göndermemelisiniz.",
          ],
        },
        {
          type: "p",
          text: "Mesajlarınızın ve fotoğraflarınızın nasıl işlendiği Gizlilik Politikasında açıklanır.",
        },
      ],
    },
    {
      id: "accounts",
      title: "7. Hesaplar ve güvenlik",
      blocks: [
        {
          type: "p",
          text: "Doğru kayıt bilgisi verin. Erişim genellikle e-posta tek kullanımlık kodları (OTP), sihirli bağlantı veya desteklenen OAuth ile sağlanır. E-posta hesabınızı, cihazlarınızı ve oturumlarınızı güvenceye almak sizin sorumluluğunuzdadır. Kimlik bilgisi paylaşımı, hesap satışı ve yetkisiz çoklu hesap kötüye kullanımı yasaktır.",
        },
        {
          type: "ul",
          items: [
            "Yetkisiz erişimi derhal " + SUPPORT_EMAIL + " adresinden bize bildirin.",
            "Kaify Ai şifre veya oturum sıfırlaması isteyebilir, oturumları iptal edebilir veya hesapları geçici kilitleyebilir.",
            "Kaify Ai delil muhafaza edebilir ve yasal soruşturmalarla iş birliği yapabilir.",
            "Kaify Ai, yasa gerektirmedikçe silinen kullanıcı içeriğini geri yükleme yükümlülüğü taşımaz.",
          ],
        },
      ],
    },
    {
      id: "license",
      title: "8. Hizmeti kullanma lisansı",
      blocks: [
        {
          type: "p",
          text: "Bu Koşullara ve abonelik durumunuza bağlı olarak Kaify Ai, yetkili erişim süresince kişisel, ticari olmayan kullanım için sınırlı, geri alınabilir, münhasır olmayan, devredilemez, alt lisanslanamaz bir lisans verir. Abonelikler erişim satın alır; yazılım, içerik veya veri derlemelerinin mülkiyetini değil.",
        },
      ],
    },
    {
      id: "acceptable-use",
      title: "9. Kabul edilebilir kullanım politikası",
      blocks: [
        {
          type: "p",
          text: "9.1 Genel. Şunları yapamazsınız:",
        },
        {
          type: "ul",
          items: [
            "Kaify Ai'ı yasa dışı, dolandırıcılık, kötüye kullanım, taciz, tehlikeli, müstehcen veya aldatıcı amaçlarla kullanmak",
            "İzin olmadan veri kazımak, taramak, hasat etmek veya erişimi otomatikleştirmek",
            "Zorunlu hukukun açıkça izin verdiği durumlar dışında tersine mühendislik yapmak",
            "Abonelik, güvenlik, hız sınırları, erişim kontrolleri veya teknik kısıtlamaları aşmak",
            "Erişimi paylaşmak veya yeniden satmak",
            "Kötü amaçlı yazılım eklemek, güvenlik açıklarından yararlanmak veya hizmete müdahale etmek",
            "Gerekli haklar olmadan içerik yüklemek",
            "Başkalarının kimliğine bürünmek veya sahte kimlik vermek",
            "Uygulanabilir olduğu yerlerde yazılı izin olmadan rakip ürün geliştirmek veya kıyaslamak için Kaify Ai'ı kullanmak",
            "Veri kümeleri, antrenman kütüphaneleri, istemler, çıktı koleksiyonları veya modeller çıkarmak",
            "Kaify Ai'ı klinik veya acil karar verme için kullanmak",
            "Yapay zekâ koçlarını arkadaş, dost, romantik veya cinsel partner olarak ya da ilişki veya duygusal bağımlılık rol yapması için kullanmak; koçlar yalnızca fitness ve beslenme koçluğu araçlarıdır",
            "Chargeback dolandırıcılığı, iade kötüye kullanımı veya promosyon kötüye kullanımı yapmak",
          ],
        },
        {
          type: "p",
          text: "Kaify Ai ihlaller için soruşturma yapabilir, hesapları kısıtlayabilir, askıya alabilir veya sonlandırabilir.",
        },
        {
          type: "p",
          text: "9.2 Yapay zekâ koçluğu, fotoğraf analizi ve içerik üretimi. Kaify Ai'ın yapay zekâ koçları, sohbeti, planları ile öğün ve vücut fotoğrafı analizi yalnızca fitness, beslenme ve genel sağlıklı yaşam amacıyla kullanılabilir. Bu özellikleri aşağıdakileri oluşturmak, yüklemek, analiz ettirmek, istemek veya paylaşmak için kullanamaz ve bu yönde komut veremezsiniz:",
        },
        {
          type: "ul",
          items: [
            "metin veya görsel olarak cinsel, pornografik veya müstehcen içerik, erotik ya da romantik rol yapma, fetiş içerik veya diğer her türlü NSFW (uygunsuz) materyal;",
            "çıplaklık: fotoğraflar cinsel organ, kalça veya açık göğüs göstermemelidir; vücut fotoğraflarında iç çamaşırı, mayo veya dar spor kıyafeti giymiş olmanız gerekir;",
            "gerçek veya kurgusal, reşit olmayan birini içeren her türlü cinsel veya cinselleştirilmiş içerik (sıfır tolerans);",
            "kendiniz dışındaki kişilerin rızası olmadan fotoğrafları veya kişisel verileri, gizlice çekilmiş görseller ya da gerçek kişilere ait deepfake ve manipüle edilmiş görseller;",
            "kendine zarar vermeyi, intiharı, yeme bozukluklarını, kusmayı, açlık diyetlerini veya tehlikeli hızlı kilo vermeyi teşvik eden ya da anlatan içerik;",
            "anabolik steroidler, reçetesiz reçeteli ilaçlar, yasa dışı uyuşturucular veya sporda yasaklı maddeler için temin, doz veya kür tavsiyesi;",
            "nefret söylemi, taciz, tehdit, şiddet, aşırıcılık veya ayrımcılık içeren içerik; başkalarının bedeniyle alay etmek dahil;",
            "hukuka aykırı, karalayıcı, fikri mülkiyet veya gizlilik haklarını ihlal eden ya da dolandırıcılığa, silah yapımına, zararlı yazılıma veya başka bir zarara yardım eden içerik;",
            "spam, reklam veya yanıltıcı içerik ya da doktor, diyetisyen, psikolog veya başka bir lisanslı uzman tavsiyesi gibi sunulan çıktılar;",
            "güvenlik filtrelerini veya kullanım sınırlarını aşma girişimleri (jailbreak, istem enjeksiyonu), sistem talimatlarını ele geçirme ya da yapay zekâyı kendi fitness ve sağlıklı yaşamınızla ilgisiz genel amaçlı veya toplu içerik üreticisi olarak kullanma.",
          ],
        },
        {
          type: "p",
          text: "Yaptırımlar. Kaify Ai ve yapay zekâ sağlayıcıları otomatik güvenlik filtreleri kullanır ve işaretlenen istemleri, yüklemeleri ve çıktıları inceleyebilir. Bir talebi reddedebilir veya durdurabilir, yasaklı yüklemeleri ve çıktıları silebilir, yapay zekâ özelliklerini kısıtlayabilir veya kapatabilir ve emredici mevzuat saklı kalmak kaydıyla hesabı iade yapmaksızın askıya alabilir veya sonlandırabiliriz. Çocukların cinsel istismarı içeren materyal kaldırılır ve yetkili makamlara bildirilir. Gönderdiğiniz istem ve içeriklerden ve çıktıları nasıl kullandığınızdan siz sorumlusunuz. Yasaklı çıktı veya kötüye kullanımı " +
            SUPPORT_EMAIL +
            " adresine bildirin.",
        },
      ],
    },
    {
      id: "ip",
      title: "10. Fikri mülkiyet",
      blocks: [
        {
          type: "p",
          text: `Kaify Ai ve lisans verenleri; yazılım (kaynak ve nesne kodu dahil), marka, ticari markalar, tasarımlar, arayüz, grafikler, metinler, videolar, antrenmanlar, programlar, veritabanları, metodolojiler, algoritmalar, istemler, derlemeler ve lisanslı üçüncü taraf içerik üzerindeki tüm haklara sahiptir. Yukarıdaki sınırlı lisans dışında size hiçbir hak devredilmez.`,
        },
      ],
    },
    {
      id: "user-content",
      title: "11. Kullanıcı içeriği",
      blocks: [
        {
          type: "p",
          text: "Gönderdiğiniz içeriğin (mesajlar, fotoğraflar, profil verileri, notlar) mülkiyeti sizde kalır. Kaify Ai'a; hizmeti işletmek ve iyileştirmek için içeriği barındırma, işleme, çoğaltma, uyarlama, iletme, görüntüleme, güvenceye alma, denetleme ve Gizlilik Politikasının izin verdiği yerlerde anonimleştirilmiş veya toplu analitik dahil olmak üzere dünya çapında, münhasır olmayan, telifsiz bir lisans verirsiniz. Bu lisans içeriğinizin mülkiyetini devretmez.",
        },
        {
          type: "p",
          text: "İçeriğiniz için gerekli hak ve izinlere sahip olduğunuzu garanti edersiniz. Kaify Ai içeriği kaldırabilir veya kısıtlayabilir ancak tüm içeriği izlemekle yükümlü değildir. Kaify Ai kullanıcı içeriğini onaylamaz. Kaify Ai açıkça bir yedekleme özelliği sunmadıkça yedeklerinizden siz sorumlusunuz.",
        },
      ],
    },
    {
      id: "payments",
      title: "12. Creem ve ödeme yapısı",
      blocks: [
        {
          type: "p",
          text: "İki ilişki geçerlidir: (1) Kaify Ai ürünü ve hizmeti sağlar ve lisanslar; (2) Creem, sitemizden alınan planlar için Kayıtlı Satıcı (Merchant of Record) ve yetkili yeniden satıcı olarak hareket eder. Bu satın alımları Creem işler. Ödeme işlemlerine Creem'in Alıcı Koşulları ve Gizlilik Bildirimi uygulanır; iadeler Kaify Ai İade Politikasına tabidir:",
        },
        {
          type: "ul",
          items: [
            `Alıcı Koşulları: ${PAYMENT_BUYER_TERMS_URL}`,
            `İade Politikası: ${LEGAL_URL}${REFUND_PATH}`,
            `Gizlilik Bildirimi: ${PAYMENT_PRIVACY_URL}`,
          ],
        },
        {
          type: "ul",
          items: [
            "Creem uygulanabilir vergileri hesaplayıp tahsil edebilir ve makbuz düzenleyebilir.",
            "Creem desteklenen ödeme yöntemlerini yönetir; kimlik doğrulama, dolandırıcılık önleme, yeniden deneme ve chargeback prosedürleri kullanabilir.",
            "Kaify Ai genellikle tam ödeme kartı numaralarını veya tam kart ayrıntılarını almaz.",
            "Creem'deki faturalama ve iletişim bilgilerinizi güncel tutun.",
            `İşlem uyuşmazlıkları, iadeler ve faturalama desteği Creem'e yönlendirilebilir (Creem müşteri portalı ${PAYMENT_CUSTOMER_PORTAL_URL} dahil).`,
            "Kaify Ai ürün erişimi konularında yardımcı olabilir ancak Creem'in yasal veya ödeme yükümlülüklerini geçersiz kılamaz.",
          ],
        },
      ],
    },
    {
      id: "subscriptions",
      title: "13. Abonelikler, yenileme ve plan değişiklikleri",
      blocks: [
        {
          type: "p",
          text: "Aylık ve yıllık planlar (ödeme ve fiyatlandırma sayfasında gösterilen adlar, aralıklar ve fiyatlar) yenilemeden önce iptal edilmedikçe otomatik yenilenir. Ücretli deneme tek ödemedir: ödeme ekranında gösterilen süre sonunda kendiliğinden biter, yenilenmez ve hesap başına bir kez kullanılabilir. Ücretler her fatura döneminin başında ve ücretli plana başladığınızda tahsil edilir. Vergiler, para birimi ve yerel fiyatlandırma bölgeye göre değişebilir ve Creem Checkout'ta gösterilir.",
        },
        {
          type: "ul",
          items: [
            "İptal için Creem Müşteri Portalı / Ayarlar'daki Üyelik bölümü (veya Kaify Ai'ın açıkladığı diğer yöntemler) kullanılır.",
            "İptal genellikle gelecek yenilemeyi durdurur; erişim, anında iptalin geçerli olduğu durumlar (örneğin hesap silme) dışında genellikle ödenen dönemin sonuna kadar devam eder.",
            "Başarısız ödemeler gecikmiş durum, yeniden denemeler, kısa bir ek süre ve ücretli özelliklerin kaybına yol açabilir.",
            "Yükseltme, düşürme, duraklatma ve orantılı ücretlendirme Creem'in faturalama kurallarına ve onay öncesi gösterilen önizlemeye tabidir.",
            "Sanal öğeler (gemler, kozmetikler) yalnızca uygulama içi kullanım için lisanslanır; nakit değeri yoktur, devredilemez ve sonlandırmada kaybedilebilir.",
            "Mobil uygulama içinde alınan gem paketleri ve benzeri öğeler App Store veya Google Play üzerinden satılır. Ücreti mağaza alır, iadeye de kendi koşullarına göre mağaza karar verir.",
          ],
        },
        {
          type: "p",
          text: "Hesap silme, abonelik iptalinden ayrıdır. Hesabınızı silmek, teknik olarak başarılı olduğunda canlı Creem aboneliklerini derhal iptal eder; ardından hesap verilerini Gizlilik Politikamız ve silme belgelerinde açıklandığı gibi siler. Silme otomatik olarak iade oluşturmaz.",
        },
      ],
    },
    {
      id: "refunds",
      title: "14. İadeler ve cayma hakları",
      blocks: [
        {
          type: "p",
          text: "Yürürlükteki hukuk veya Creem'in bağlayıcı politikalarının gerektirdiği durumlar dışında ödemeler iade edilemez ve değiştirilemez. İptal genellikle gelecek yenilemeyi engeller ancak tamamlanmış bir fatura dönemini geriye dönük iade etmez.",
        },
        {
          type: "p",
          text: `İadeler ve yasal cayma / düşünme süresi hakları (dijital içerik veya hizmetlere uygulanabildiği yerlerde) Kaify Ai İade Politikası (${LEGAL_URL}${REFUND_PATH}) ve Creem'in Alıcı Koşulları kapsamında yürütülür. Kaify Ai takdirî yardım sağlayabilir ancak yürürlükteki hukuk ve Creem'in onaylı süreci dışında iade vaat etmez. Dolandırıcılık, kötüye kullanım, manipülasyon veya tekrarlayan iade suistimali için iadeler, yasaya tabi olarak reddedilebilir. Başarılı bir iade veya chargeback, ilgili ücretli erişimin askıya alınması veya kaldırılmasıyla sonuçlanabilir.`,
        },
        {
          type: "p",
          text: "Bu Koşullar, feragat edilemeyen zorunlu tüketici, cayma veya kusurlu dijital hizmet haklarından feragat etmez.",
        },
      ],
    },
    {
      id: "price-changes",
      title: "15. Fiyat ve özellik değişiklikleri",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai yeni planlar sunabilir ve gelecek fatura dönemleri için abonelik fiyatlarını değiştirebilir. Fiyat değişiklikleri zaten ödenmiş bir fatura dönemini geriye dönük etkilemez. Mevcut yinelenen bir abonelik için artan fiyat, Kaify Ai, Creem veya her ikisi aracılığıyla bildirimin ardından gelecek bir yenilemede yürürlüğe girebilir. Yürürlükteki hukuk olumlu onay gerektiriyorsa, artan fiyat bu onay olmadan tahsil edilmez. Yeni fiyatı kabul etmezseniz abonelik Kaify Ai'ın izin verdiği yerde mevcut fiyatta kalabilir veya o sıradaki fatura döneminin sonunda sona erebilir. Yeni fiyat yürürlüğe girmeden önce iptal edebilirsiniz. Vergiler, döviz çevrimi ve ödeme yöntemi ücretleri izin verilen yerlerde bağımsız olarak değişebilir.",
        },
        {
          type: "p",
          text: "Fiyat sayfasındaki yeni bir fiyat, mevcut aboneliğinizi kendiliğinden değiştirmez. Planınızı değiştirirseniz tutarı onaylamadan önce görürsünüz.",
        },
      ],
    },
    {
      id: "suspension",
      title: "16. Askıya alma ve sonlandırma",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai; Koşul ihlalleri, ödeme yapılmaması, chargeback veya şüpheli ödeme kötüye kullanımı, dolandırıcılık veya güvenlik tehditleri, tehlikeli veya yasa dışı davranış, fikri mülkiyet kötüye kullanımı, Creem talepleri, yasal veya düzenleyici yükümlülükler, Kaify Ai/kullanıcılar/üçüncü taraflara risk, açıklanan yerlerde uzun süreli hareketsizlik veya hizmetin sonlandırılması nedeniyle erişimi askıya alabilir veya sonlandırabilir. Ciddi güvenlik, dolandırıcılık, güvenlik veya yasal tehditlerde derhal işlem yapılabilir. Makul ve yasal olarak gerekli olduğunda Kaify Ai bildirim yapar ve " +
            SUPPORT_EMAIL +
            " üzerinden itiraz kanalı sağlar.",
        },
        {
          type: "p",
          text: "Sonuçlar hesap erişiminin kaybı, abonelik değişiklikleri, içeriğin kullanılamaması ve sınırlı iade uygunluğu içerebilir. Doğası gereği devam etmesi gereken hükümler (fikri mülkiyet, feragatler, sorumluluk sınırları, uygulanabilir olduğu yerlerde tazmin ve uygulanacak hukuk dahil) sonlandırmadan sonra da geçerlidir. Veriler yasal talepler, dolandırıcılık önleme, muhasebe veya uyum için gerektiği şekilde saklanabilir.",
        },
      ],
    },
    {
      id: "disclaimers",
      title: "17. Garanti feragatleri",
      blocks: [
        {
          type: "p",
          text: 'YASANIN İZİN VERDİĞİ AZAMİ ÖLÇÜDE HİZMET "OLDUĞU GİBİ" VE "MEVCUT OLDUĞU ŞEKİLDE" SUNULUR. KAIFY; TİCARİ ELVERİŞLİLİK, BELİRLİ BİR AMACA UYGUNLUK, HAK İHLALİ OLMAMASI (FERAGAT EDİLEBİLDİĞİ YERDE), SÜREKLİ KULLANILABİLİRLİK, HATASIZ İŞLEYİŞ, DOĞRULUK, EKSİKSİZLİK, FITNESS VEYA SAĞLIK SONUÇLARI, UYUMLULUK, VERİ KORUNMASI, ÜÇÜNCÜ TARAF HİZMETLERİ, AI ÇIKTILARI, KULLANICI İÇERİĞİ VE HER OLASI TEHDİDE KARŞI GÜVENLİK GARANTİLERİNDEN FERAGAT EDER. Yasal olarak hariç tutulamayan zorunlu garantiler ve tüketici güvenceleri etkilenmez.',
        },
      ],
    },
    {
      id: "liability",
      title: "18. Sorumluluğun sınırlandırılması",
      blocks: [
        {
          type: "p",
          text: `YASANIN İZİN VERDİĞİ AZAMİ ÖLÇÜDE ${LEGAL_ENTITY} VE KORUNAN BİREYLERİ İLE BAĞLI KURULUŞLARI; DOLAYLI, ARIZİ, ÖZEL, ÖRNEK NİTELİĞİNDE, CEZAİ VEYA SONUÇ OLARAK DOĞAN ZARARLARDAN; YA DA KÂR, GELİR, FIRSAT, İYİ NİYET, BEKLENEN TASARRUF, VERİ VEYA İŞ KESİNTİSİ KAYIPLARINDAN; YA DA TALİMATLARINIZ, HATALI KULLANICI VERİSİ, GÜVENSİZ EGZERSİZ SEÇİMLERİ, ÜÇÜNCÜ TARAF SİSTEMLERİ, İNTERNET ARIZALARI, ÖDEME SAĞLAYICISI KESİNTİLERİ VEYA MÜCBİR SEBEP OLAYLARINDAN KAYNAKLANAN ZARARLARDAN SORUMLU DEĞİLDİR.`,
        },
        {
          type: "p",
          text: `ZORUNLU HUKUKA TABİ OLARAK, HİZMETTEN DOĞAN TOPLAM SORUMLULUK (A) TALEBE YOL AÇAN OLAYDAN ÖNCEKİ ON İKİ (12) AYDA KAIFY İÇİN ÖDEDİĞİNİZ TUTARLAR VEYA (B) 100 USD'DEN BÜYÜK OLANIYLA SINIRLIDIR. BU SINIRLAMALAR, UYGULANABİLDİĞİ YERDE, HUKUKİ DAYANAK NE OLURSA OLSUN VE OLASI KAYIP BİLDİRİLMİŞ OLSA BİLE GEÇERLİDİR.`,
        },
        {
          type: "p",
          text: "Yasal olarak sorumluluk doğuran ihmalden kaynaklanan ölüm veya kişisel yaralanma, dolandırıcılık, kasten kötü niyetli davranış veya yürürlükteki hukuk kapsamında sınırlanamayacak diğer sorumluluklar (AB/BK/Türkiye zorunlu tüketici hakları dahil) hariç tutulmaz veya sınırlanmaz.",
        },
      ],
    },
    {
      id: "indemnity",
      title: "19. Tazmin",
      blocks: [
        {
          type: "p",
          text: `Kaify Ai'ı ticari sıfatla kullanıyorsanız, yasanın izin verdiği ölçüde, yasa dışı kullanımınız, Koşul ihlalleriniz, kullanıcı içeriğiniz, üçüncü taraf haklarının ihlali, dolandırıcılık, hesap kötüye kullanımı veya davranışınızdan kaynaklanan düzenleyici taleplerden doğan iddialara karşı ${LEGAL_ENTITY}'yi ve yöneticilerini, yetkililerini, çalışanlarını ve temsilcilerini tazmin eder ve zarar görmemelerini sağlarsınız.`,
        },
        {
          type: "p",
          text: "Tüketiciler için tazmin yükümlülükleri yalnızca yetki alanınızda uygulanabilir olduğu ölçüde geçerlidir ve yasaklandığı yerlerde Kaify Ai'ın kendi kusurunu size kaydırmaz.",
        },
      ],
    },
    {
      id: "governing-law",
      title: "20. Uygulanacak hukuk ve uyuşmazlıklar",
      blocks: [
        {
          type: "p",
          text: `Bu Koşullar ${GOVERNING_LAW} hukukuna tabidir. ${VENUE} mahkemeleri ve icra daireleri münhasır olmayan yetkiye sahiptir. Tüketiciyseniz bu seçim, ikamet ettiğiniz ülkenin emredici hukukunun sağladığı korumayı ve orada dava açma hakkınızı ortadan kaldırmaz; Türkiye'deki tüketiciler her yıl belirlenen parasal sınırlar içinde yerleşim yerlerindeki Tüketici Hakem Heyetine veya Tüketici Mahkemesine de başvurabilir.`,
        },
        {
          type: "p",
          text: `Önce 30 gün içinde gayriresmî çözüm denemek için ${SUPPORT_EMAIL} adresinden iletişime geçin. Bu Koşullar zorunlu tahkim hükmü veya toplu davadan feragat hükmü içermez.`,
        },
      ],
    },
    {
      id: "general",
      title: "21. Genel hükümler",
      blocks: [
        {
          type: "ul",
          items: [
            "Tam sözleşme: bu Koşullar ile dahil edilen politikalar (Gizlilik, Çerezler, Tıbbi Feragat) ve sipariş/ödeme koşulları, zorunlu hukuka tabi olarak sözleşmeyi oluşturur.",
            "Bölünebilirlik: geçersiz hükümler gerekli asgari ölçüde düzeltilir; geri kalanı yürürlükte kalır.",
            "Feragat yok: bir hükmü uygulamamak feragat sayılmaz.",
            "Devir: Kaify Ai bağlı kuruluşa, halefe, alıcıya veya devralana devredebilir; siz, zorunlu hukukun izin verdiği durumlar dışında onay olmadan devredemezsiniz.",
            "Elektronik iletişim: bildirimleri elektronik almayı kabul edersiniz.",
            "Mücbir sebep: Kaify Ai makul kontrolü dışındaki gecikmelerden sorumlu değildir.",
            "Bağımsız yükleniciler: ortaklık veya istihdam ilişkisi doğmaz.",
            "Üçüncü taraf lehtar yok; açıkça belirtilenler hariç (uygulanabilir olduğu yerlerde 1. ve 18. Bölümlerin sınırlı lehtarları olarak korunan bireyler dahil).",
            "İngilizce esas alınır: Bu Koşulların birincil dili İngilizcedir; zorunlu yerel dil bildiriminin gerekli olduğu durumlar dışında çeviriler kolaylık içindir.",
            `Bildirimler: ${SUPPORT_EMAIL}; gizlilik: ${PRIVACY_EMAIL}; Gizlilik Politikası: ${PRIVACY_PATH}.`,
          ],
        },
      ],
    },
    {
      id: "changes",
      title: "22. Değişiklikler",
      blocks: [
        {
          type: "p",
          text: `Bu Koşulları güncelleyebiliriz. Önemli değişiklikler gerektiğinde uygulama içinden veya e-postayla bildirilir. Yasanın izin verdiği ölçüde yürürlük tarihinden sonra kullanıma devam etmeniz kabul sayılır. Sürüm: ${TERMS_VERSION}.`,
        },
      ],
    },
  ],
  footer: `Sorular: ${SUPPORT_EMAIL} · Gizlilik: ${PRIVACY_EMAIL}`,
};

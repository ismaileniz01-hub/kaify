import {
  LEGAL_ENTITY,
  LEGAL_OPERATIONAL_ADDRESS,
  LEGAL_URL,
  PAYMENT_PRIVACY_URL,
  PRIVACY_VERSION,
  SUPPORT_EMAIL,
} from "@/lib/legal/constants";
import type { LegalDocument } from "./types";

export const PRIVACY_DOCUMENT_TR: LegalDocument = {
  title: "Gizlilik Politikası",
  subtitle: `Son güncelleme: 29 Aralık 2026 · Sürüm ${PRIVACY_VERSION}`,
  intro: `Bu Gizlilik Politikası; ${LEGAL_URL} adresini ziyaret ettiğinizde veya Kaify Ai uygulamasını kullandığınızda ${LEGAL_ENTITY} ("Kaify Ai", "biz") olarak hangi kişisel verileri kullandığımızı, neden kullandığımızı, ne kadar sakladığımızı ve sizin neler yapabileceğinizi anlatır. Kısaca: verilerinizi size koçluk yapmak ve hizmeti çalıştırmak için kullanırız. Satmayız, reklam göstermeyiz.`,
  sections: [
    {
      id: "controller",
      title: "1. Kim sorumlu",
      blocks: [
        {
          type: "p",
          text: `Veri sorumlusu: ${LEGAL_ENTITY}, ${LEGAL_OPERATIONAL_ADDRESS}. Verilerinizle ilgili her soru ve talep için ${SUPPORT_EMAIL} adresine yazın.`,
        },
        {
          type: "p",
          text: "Bu politika sitemizi, uygulamalarımızı ve size gönderdiğimiz mesajları kapsar. Bağlantı verdiğimiz başka sitelerin kendi politikaları vardır.",
        },
      ],
    },
    {
      id: "categories",
      title: "2. Kullandığımız veriler",
      blocks: [
        {
          type: "ul",
          items: [
            "Hesap: e-posta, ad, dil, saat dilimi, ülke, giriş kimlikleri ve eklerseniz profil fotoğrafı",
            "Yaş: en az 16 yaşında olduğunuzu doğrulamak ve güvenli sınırlar koymak için doğum tarihiniz",
            "Vücut ve hedefler: boy, kilo, verirseniz cinsiyet, hedef, deneyim, aktivite düzeyi ve ekipman",
            "Sağlık ve antrenman: antrenmanlar, öğünler, su, adımlar, günlük girişler, yazdığınız alerji, sakatlık ve rahatsızlıklar",
            "Konuşmalar: koçlara yazdıklarınız, cevapları ve koçların sizi hatırlamak için tuttuğu notlar",
            "Fotoğraflar: analiz için gönderdiğiniz öğün ve vücut fotoğrafları ile sonuçları",
            "Cihaz ve güvenlik: IP adresi, tarayıcı ve cihaz türü, giriş yapılmış cihazlar, güvenlik kayıtları ve hata raporları",
            "Satın alımlar: plan, durum, sipariş numaraları ve fatura e-postası. Tam kart numaranız bize hiç gelmez",
            "Destek mesajları ile verdiğiniz veya geri çektiğiniz onayların kayıtları",
          ],
        },
        {
          type: "p",
          text: "Bunların çoğu sizden veya Kaify Ai kullanımınızdan gelir. Apple veya Google ile giriş yaparsanız bize verdikleri e-postayı ve kimliği alırız. Ödeme şirketi, bir satın alımın geçerli olup olmadığını bildirir. Hakkınızda veri satın almayız.",
        },
        {
          type: "p",
          text: "Apple Sağlık veya Health Connect adımları: yalnızca bağlarsanız son 7 günün adım sayılarını okuruz. Bunları hareketinizi göstermek ve size koçluk yapmak için kullanırız; reklam için asla kullanmayız ve oraya hiçbir şey yazmayız. Health Connect'ten gelen verileri, Sınırlı Kullanım (Limited Use) şartları dahil Health Connect izin politikasına uygun kullanırız.",
        },
        {
          type: "p",
          text: "Sesle yazma: sohbetteki mikrofon düğmesini kullanırsanız konuşmanızı yazıya tarayıcınız veya telefonunuz kendi hizmetiyle çevirir. Bize yalnızca yazı ulaşır.",
        },
        {
          type: "p",
          text: "Hesap açmak ve size koçluk yapmak için e-posta, ad, doğum tarihi ve temel vücut bilgileri gerekir. Bunlar olmadan hizmeti sunamayız. İsteğe bağlı olarak işaretlenen her şeyi boş bırakabilirsiniz.",
        },
      ],
    },
    {
      id: "purposes-bases",
      title: "3. Neden kullanıyoruz ve hukuki dayanağı",
      blocks: [
        {
          type: "ul",
          items: [
            "Hesabınızı, planlarınızı, koçluğu ve satın alımları yürütmek: sizinle olan sözleşmemiz",
            "Sağlık verilerini, konuşmaları ve fotoğrafları yapay zekâ ile işlemek: açık rızanız",
            "Bildirim göndermek ve isteğe bağlı çerezleri yüklemek: onayınız",
            "Hizmeti güvende tutmak, kötüye kullanımı önlemek, hataları düzeltmek ve hangi özelliklerin kullanıldığını görmek: güvenli ve çalışan bir hizmetteki meşru menfaatimiz",
            "Ödeme kayıtlarını saklamak ve resmî makamlara cevap vermek: hukuki yükümlülük",
            "Talep ve uyuşmazlıkları yürütmek: haklarımızı korumadaki meşru menfaatimiz",
          ],
        },
        {
          type: "p",
          text: "Bir onayı istediğiniz zaman Ayarlar → Gizlilik ve güvenlik bölümünden geri çekebilirsiniz. Daha önce yapılanlar hukuka uygun kalır; koç sohbeti ve fotoğraf analizi, yeniden onay verene kadar durur.",
        },
      ],
    },
    {
      id: "health",
      title: "4. Sağlık verileri",
      blocks: [
        {
          type: "p",
          text: "Sağlık ve fitness verileri hassastır; bu yüzden onları yalnızca istediğiniz koçluğu sunmak için kullanırız. Satmayız, reklam için kullanmayız; veri tüccarlarına, sigortacılara veya işverenlere vermeyiz. Bunlarla kendimize ait yapay zekâ modelleri eğitmeyiz.",
        },
        {
          type: "p",
          text: "Kaify Ai bir sağlıklı yaşam hizmetidir, sağlık kuruluşu değildir ve ABD'deki HIPAA kapsamında değildir. Washington My Health My Data Act gibi bir eyalet yasası sizin için geçerliyse o yasanın verdiği haklara sahipsiniz; kullanmak için bize yazın.",
        },
      ],
    },
    {
      id: "ai",
      title: "5. Yapay zekâ koçluğu ve fotoğraflar",
      blocks: [
        {
          type: "p",
          text: "Koçlar insan değil, yapay zekâdır. Size cevap verebilmek için mesajınız, gönderdiğiniz fotoğraf ve profilinizin cevap için gereken bölümleri, yapay zekâ modellerini kullandığımız şirketlere gönderilir: Amerika Birleşik Devletleri'ndeki Anthropic ve Google. Adınızı ve e-posta adresinizi eklemeyiz. Bu, yalnızca siz kabul ettikten sonra olur.",
        },
        {
          type: "p",
          text: "Öğün ve vücut fotoğrafları analiz için kullanılır, sonrasında sunucularımıza kaydedilmez; yalnızca sonucu saklarız.",
        },
        {
          type: "p",
          text: "Canlı form kontrolü: kullanılabilir durumdaysa ve siz başlatırsanız kamera görüntüsü kendi cihazınızda incelenir. Video kaydedilmez, saklanmaz, bize veya başkasına gönderilmez. Rehberli bir antrenmanı bitirdiğinizde yalnızca rakamları kaydedilir: hareketler, setler, tekrarlar, ağırlık ve gereken düzeltmeler.",
        },
        {
          type: "p",
          text: "Koçların önerileri otomatiktir ve yanlış olabilir. Tıbbi tavsiye değildir. Hakkınızda, otomatik yollarla hukuki veya benzer ölçüde önemli sonuç doğuran bir karar vermeyiz.",
        },
      ],
    },
    {
      id: "sharing",
      title: "6. Veriler ne zaman Kaify Ai dışına çıkar",
      blocks: [
        {
          type: "p",
          text: "Verileri yalnızca hizmetin gerektirdiği kadar ve yalnızca şunlarla paylaşırız:",
        },
        {
          type: "ul",
          items: [
            "Hizmeti bizim için çalıştıran barındırma, veritabanı ve dosya saklama şirketleri. Veritabanı Avrupa Birliği'ndedir (Almanya)",
            "Mesajlar ve fotoğraflar için 5. bölümde anlatılan yapay zekâ şirketleri (Amerika Birleşik Devletleri)",
            "Bot koruması, kötüye kullanım sınırları ve hata raporları için güvenlik ve güvenilirlik şirketleri: IP adresi, tarayıcı bilgileri ve teknik kayıtlar (Avrupa Birliği ve Amerika Birleşik Devletleri)",
            "Bildirimleri açarsanız telefonunuzun veya tarayıcınızın üreticisinin bildirim hizmeti: cihaz anahtarı ve bildirim metni",
            "E-posta şirketleri: giriş kodlarını ve yalnızca kaydolduysanız bültenimizi iletmek için e-posta adresiniz",
            `Planlarımızın satıcısı ve ödeme şirketi Creem. Topladığı ödeme verilerinden kendisi sorumludur (${PAYMENT_PRIVACY_URL}). Uygulama içindeki satın alımları App Store veya Google Play ile bunları bizim için doğrulayan bir şirket yürütür. Aralık 2026 öncesindeki satın alımları önceki ödeme şirketi yürütmüştür`,
            "Kanunun gerektirdiği hallerde resmî makamlar ve mahkemeler; işletme devredilirse aynı korumalarla devralan",
          ],
        },
        {
          type: "p",
          text: "Bizim için çalışan şirketler verileri yalnızca bize hizmet vermek için kullanabilir ve en az bu politikada anlatıldığı kadar korumak zorundadır. Ülke sıralaması yalnızca ülke toplamlarını gösterir; adınız veya size ait herhangi bir bilgi orada yer almaz.",
        },
        {
          type: "p",
          text: "Bu şirketlerin bir kısmı ülkenizin dışında, çoğunlukla Amerika Birleşik Devletleri'ndedir. Kanunun gerektirdiği yerlerde aktarım; yeterlilik kararına, standart sözleşme hükümlerine veya izin verilen başka bir dayanağa göre yapılır. Koç sohbetlerinin metni Aralık 2026'ya kadar Çin Halk Cumhuriyeti'ndeki bir yapay zekâ şirketi tarafından da işlenmiştir; bu sona ermiştir.",
        },
      ],
    },
    {
      id: "cookies",
      title: "7. Çerezler",
      blocks: [
        {
          type: "p",
          text: "Zorunlu çerezler oturumunuzu açık ve güvende tutar. Diğer her şey yalnızca kabul ederseniz yüklenir. Ayrıntılar ve seçimleriniz Çerez Politikası'ndadır.",
        },
      ],
    },
    {
      id: "retention",
      title: "8. Verileri ne kadar saklıyoruz",
      blocks: [
        {
          type: "ul",
          items: [
            "Hesap ve profil: hesabınızı silene kadar",
            "Sohbetler ve koç notları: yazıldıkları günden itibaren 24 ay. Eski sohbetler silinmeden önce sizi uyarırız",
            "Antrenmanlar, öğünler, adımlar ve diğer sağlık rakamları: en fazla 36 ay",
            "Bildirimler: 12 ay",
            "Onay kayıtları: hesabınızı silene kadar",
            "Ödeme olayları: vergi ve muhasebe için en fazla 7 yıl. Hesabınızı sildiğinizde artık sizinle ilişkilendirilmez",
          ],
        },
        {
          type: "p",
          text: "Yedeklerdeki ve hizmet aldığımız şirketlerin kayıtlarındaki kopyalar, üzerlerine yazıldığında biraz daha geç silinir.",
        },
      ],
    },
    {
      id: "security",
      title: "9. Güvenlik",
      blocks: [
        {
          type: "p",
          text: "Veriler şifreli bağlantılarla taşınır, her üye yalnızca kendi kayıtlarına erişebilir, bizim erişimimiz sınırlıdır ve yönetici işlemleri kaydedilir. Ayarlar'dan iki adımlı girişi açabilir ve giriş yapılmış cihazlarınızı görebilirsiniz. Hiçbir sistem kusursuz güvenli değildir; bir ihlal sizi riske sokarsa size ve makamlara kanunun gerektirdiği şekilde haber veririz.",
        },
      ],
    },
    {
      id: "rights",
      title: "10. Haklarınız",
      blocks: [
        {
          type: "p",
          text: "Herkes şunları doğrudan Ayarlar → Gizlilik ve güvenlik bölümünden yapabilir: verilerini indirmek, yapay zekâ onayını geri çekmek ve hesabını silmek. Profilinizi istediğiniz zaman düzeltebilirsiniz.",
        },
        {
          type: "p",
          text: "Yaşadığınız yere göre ayrıca verilerinize erişmeyi ve kimlere aktarıldığını öğrenmeyi, düzeltilmesini veya silinmesini, kullanımının sınırlanmasını, kullanımına itiraz etmeyi, taşınabilir biçimde almayı ve bu hakları kullandığınız için olumsuz davranış görmemeyi isteyebilirsiniz. ABD'de yaşayanlar verilerinin satılmasını veya paylaşılmasını da reddedebilir; biz ikisini de yapmayız.",
        },
        {
          type: "p",
          text: `${SUPPORT_EMAIL} adresine yazın. Talebin sizden geldiğini doğrulamamız gerekebilir; 30 gün içinde cevap veririz. Cevaptan memnun kalmazsanız bize itiraz edebilir veya veri koruma kurumunuza şikâyette bulunabilirsiniz.`,
        },
      ],
    },
    {
      id: "minors",
      title: "11. 16 ve 17 yaşındaki üyeler",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai 16 yaş ve üzeri içindir. 18 yaşından küçük üyelerde daha sıkı koçluk sınırları uygularız. 16 yaşından küçük birine ait olduğu anlaşılan hesapları sileriz; böyle bir hesap biliyorsanız lütfen bize yazın.",
        },
      ],
    },
    {
      id: "deletion",
      title: "12. Hesabınızı silmek",
      blocks: [
        {
          type: "p",
          text: `Hesabınızı Ayarlar → Gizlilik ve güvenlik bölümünden silebilir, uygulama artık yüklü değilse ${LEGAL_URL}/delete-account adresinden silinmesini isteyebilirsiniz. Sitemizden alınmış ve süren bir plan varsa önce o iptal edilir, sonra verileriniz silinir. Yalnızca planı iptal etmek hesabınızı silmez. Hesabı silmek kendiliğinden iade doğurmaz. Giriş yapamıyorsanız hesaptaki e-posta adresinden ${SUPPORT_EMAIL} adresine yazın.`,
        },
      ],
    },
    {
      id: "regional",
      title: "13. Bölgesel bilgiler",
      blocks: [
        {
          type: "p",
          text: "Türkiye: 6698 sayılı Kanun kapsamındaki aydınlatma metni /kvkk sayfasındadır. Avrupa Ekonomik Alanı, Birleşik Krallık ve İsviçre: hukuki dayanaklar 3. bölümdedir; sağlık verileri GDPR 9(2)(a) uyarınca açık rızayla işlenir. Diğer ülkelerde yerel hukukunuzun tanıdığı haklara sahipsiniz.",
        },
      ],
    },
    {
      id: "changes",
      title: "14. Değişiklikler",
      blocks: [
        {
          type: "p",
          text: `Önemli bir şeyi değiştirdiğimizde bunu yürürlüğe girmeden önce uygulamada veya e-postayla bildirir, gerekiyorsa yeniden onayınızı isteriz. Yerel hukukunuz aksini gerektirmedikçe İngilizce metin esas alınır. Sürüm: ${PRIVACY_VERSION}.`,
        },
      ],
    },
  ],
  footer: `İletişim: ${SUPPORT_EMAIL}`,
};

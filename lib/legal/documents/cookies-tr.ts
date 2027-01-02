import {
  COOKIES_VERSION,
  LEGAL_URL,
  PRIVACY_PATH,
} from "@/lib/legal/constants";
import type { LegalDocument } from "./types";

export const COOKIES_DOCUMENT_TR: LegalDocument = {
  title: "Çerez Politikası",
  subtitle: `Son güncelleme: 29 Aralık 2026 · Sürüm ${COOKIES_VERSION}`,
  intro: `Bu Çerez Politikası, Kaify Ai'ın (${LEGAL_URL}) tarayıcınızda hangi çerezleri ve benzer depolamayı kullandığını ve bunları nasıl yönetebileceğinizi açıklar.`,
  sections: [
    {
      id: "overview",
      title: "1. Genel bakış ve onay",
      blocks: [
        {
          type: "p",
          text: "Zorunlu çerezler her zaman açıktır, çünkü hizmet onlarsız çalışmaz. İsteğe bağlı olan her şey yalnızca siz kabul ettikten sonra yüklenir. Kararınızı bu sayfadaki veya sayfa altındaki Çerez tercihleri düğmesiyle istediğiniz zaman değiştirebilirsiniz. Tarayıcınız Global Privacy Control sinyali gönderiyorsa isteğe bağlı çerezler kapalı kalır.",
        },
      ],
    },
    {
      id: "essential",
      title: "2. Kesinlikle gerekli",
      blocks: [
        {
          type: "ul",
          items: [
            "Giriş çerezleri: oturumunuzu en fazla 30 gün açık tutar",
            "kaify_csrf: önemli işlemleri sahte isteklere karşı korur",
            "kaify_stepup: ikinci giriş adımını onayladığınızı 10 dakika hatırlar",
            "kaify-lang: diliniz, 1 yıl",
            "kaify_cookie_consent: tarihi ve sürümüyle birlikte çerez seçiminiz (yerel depolama)",
            "kaify_legal_pending: kayıt sırasında Koşulları kabul ettiğinizi hatırlar (yerel depolama)",
            "Giriş ve kayıtta bot koruması: işareti o ekranlarda görünen dış bir şirketin denetimi. Kendi çerezlerini ayarlayabilir",
            "Creem Checkout: başlattığınız ödemeyi açar ve korur; Creem orada kendi çerezlerini ayarlar",
          ],
        },
      ],
    },
    {
      id: "functional",
      title: "3. Bu cihazdaki ayarlarınız",
      blocks: [
        {
          type: "p",
          text: "Yeniden seçmek zorunda kalmayın diye küçük tercihleri tarayıcınızda tutarız: birim (kaify-unit), sesler, görülmüş seri animasyonları, geldiğiniz davet kodu, çevrimdışıyken gönderilmeyi bekleyen mesajlar. Bunlar cihazınızda kalır ve reklam için kullanılmaz.",
        },
      ],
    },
    {
      id: "analytics",
      title: "4. İsteğe bağlı: analiz ve pazarlama",
      blocks: [
        {
          type: "p",
          text: "Yalnızca isteğe bağlı çerezleri kabul ederseniz sitemiz, kullanım ölçümünü ve bültenimizi gönderen dış şirketin betiğini yükler. Bu betik çerez ayarlayabilir ve ziyaretinizi tanıyabilir. Mobil uygulama bunları hiç yüklemez.",
        },
      ],
    },
    {
      id: "errors",
      title: "5. Hata raporları",
      blocks: [
        {
          type: "p",
          text: "Bir şey bozulduğunda, düzeltebilmemiz için hataları bizim adımıza izleyen şirkete teknik bir rapor gider. Reklam çerezi ayarlamaz; raporlardan kişisel ayrıntıları çıkarırız.",
        },
      ],
    },
    {
      id: "manage",
      title: "6. Çerezleri yönetmek",
      blocks: [
        {
          type: "p",
          text: `Çerez tercihleri düğmesini kullanın veya tarayıcınızdan site verilerini silin; bu durumda oturumunuz kapanır ve seçiminiz yeniden sorulur. Verileriniz hakkında daha fazlası: ${PRIVACY_PATH}. Sürüm: ${COOKIES_VERSION}.`,
        },
      ],
    },
  ],
};

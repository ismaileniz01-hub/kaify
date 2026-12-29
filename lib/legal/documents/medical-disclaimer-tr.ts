import {
  LEGAL_ENTITY,
  MEDICAL_DISCLAIMER_VERSION,
  SUPPORT_EMAIL,
  TERMS_PATH,
} from "@/lib/legal/constants";
import type { LegalDocument } from "./types";

export const MEDICAL_DISCLAIMER_DOCUMENT_TR: LegalDocument = {
  title: "Tıbbi ve Fitness Feragati",
  subtitle: `Son güncelleme: 29 Aralık 2026 · Sürüm ${MEDICAL_DISCLAIMER_VERSION}`,
  intro:
    "Bu metin Kaify Ai'daki bütün içerik, koç, plan, yapay zekâ çıktısı ve analizler için geçerlidir ve Kullanım Koşulları'nı tamamlar.",
  sections: [
    {
      id: "not-medical",
      title: "1. Tıbbi hizmet değildir",
      blocks: [
        {
          type: "p",
          text: `${LEGAL_ENTITY}; sağlık kuruluşu, hekim, diyetisyen, fizyoterapist, acil yardım hizmeti, sigortacı veya tıbbi cihaz üreticisi değildir. Hastalıklara teşhis koymaz, tedavi etmez, ilaç yazmaz ve hastalık önlemez.`,
        },
      ],
    },
    {
      id: "risks",
      title: "2. Doğal riskler",
      blocks: [
        {
          type: "p",
          text: "Egzersiz, beslenme değişiklikleri, oruç ve takviyeler yaralanma veya hastalık riski taşır. Kendi isteğinizle katılırsınız ve kanunun izin verdiği ölçüde olağan riskleri üstlenirsiniz. Güvenli bir ortam ve size uygun bir yoğunluk seçin.",
        },
      ],
    },
    {
      id: "stop",
      title: "3. Ne zaman durmalısınız",
      blocks: [
        {
          type: "p",
          text: "Ağrı, baş dönmesi, baygınlık hissi, göğüste rahatsızlık, olağan dışı nefes darlığı veya sizi endişelendiren başka bir belirti olursa egzersizi bırakın ve yardım alın. Acil durumda 112'yi veya bulunduğunuz yerdeki acil numarayı arayın. Acil yardım için koçlara yazmayın.",
        },
      ],
    },
    {
      id: "ai",
      title: "4. Yapay zekâ çıktıları",
      blocks: [
        {
          type: "p",
          text: "Yapay zekâ koçları yanılabilir. Çıktılar genel sağlıklı yaşam bilgisidir, kişiye özel tıbbi tavsiye değildir ve sağlık uzmanları tarafından incelenmez.",
        },
      ],
    },
    {
      id: "professional",
      title: "5. Uzman görüşü",
      blocks: [
        {
          type: "p",
          text: "Egzersiz veya beslenme programına başlamadan ya da değiştirmeden önce, özellikle gebeyseniz, sakatlığınız veya belirtileriniz varsa, ilaç kullanıyorsanız veya bir rahatsızlığınız varsa bir uzmana danışın.",
        },
      ],
    },
    {
      id: "more",
      title: "6. Daha fazla bilgi",
      blocks: [
        {
          type: "p",
          text: `Sözleşmenin tamamı: ${TERMS_PATH}. Sorular: ${SUPPORT_EMAIL}.`,
        },
      ],
    },
  ],
};

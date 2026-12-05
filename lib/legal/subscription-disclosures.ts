/**
 * Short-form subscription and health disclosure copy for UI surfaces.
 * Full legal terms live in Terms of Service; do not contradict this copy.
 */

import {
  PAYMENT_BUYER_TERMS_URL,
  PAYMENT_PRIVACY_URL,
  REFUND_PATH,
} from "@/lib/legal/constants";

export const SUBSCRIPTION_DISCLOSURES = {
  pricingNearCta: {
    en: "Paid plans renew automatically via Creem (Merchant of Record) until you cancel. Price and tax shown at checkout. Cancel anytime in Settings → Manage billing before renewal to avoid the next charge. Creem Buyer Terms and Refund Policy apply to the payment.",
    tr: "Ücretli planlar, iptal edene kadar Creem (Merchant of Record) üzerinden otomatik yenilenir. Fiyat ve vergi ödeme ekranında görünür. Sonraki ücreti ödememek için yenilemeden önce Ayarlar → Faturalandırmayı yönet üzerinden iptal edin. Ödeme için Creem Alıcı Şartları ve İade Politikası geçerlidir.",
  },
  checkoutLaunch: {
    en: "You will complete purchase with Creem. Creem collects payment and applicable taxes. Kaify provides the fitness service. See Creem Buyer Terms and Privacy Notice, and the Kaify Ai Refund Policy.",
    tr: "Satın alma Creem ile tamamlanır. Ödemeyi ve geçerli vergileri Creem tahsil eder. Kaify fitness hizmetini sağlar. Creem Alıcı Şartları ve Gizlilik Bildirimi ile Kaify Ai İade Politikası'na bakın.",
  },
  accountSubscription: {
    en: "Your subscription status is managed with Creem. Use Manage billing to cancel, update payment method, or view invoices. Cancelling stops future renewals; access usually continues until the paid period ends unless immediate cancellation applies.",
    tr: "Abonelik durumunuz Creem ile yönetilir. İptal, ödeme yöntemi veya faturalar için Faturalandırmayı yönet'i kullanın. İptal sonraki yenilemeleri durdurur; anında iptal geçerli değilse erişim genellikle ödenen dönemin sonuna kadar sürer.",
  },
  cancellation: {
    en: "Cancel before the renewal date to avoid the next charge. Account deletion separately cancels live subscriptions immediately when successful and deletes your Kaify account — it is not the same as Manage billing cancel, and does not automatically create a refund.",
    tr: "Sonraki ücreti önlemek için yenileme tarihinden önce iptal edin. Hesap silme, başarılı olduğunda canlı abonelikleri hemen iptal eder ve Kaify hesabınızı siler — Faturalandırmayı yönet iptaliyle aynı değildir ve otomatik iade oluşturmaz.",
  },
  priceChange: {
    en: "Future prices may change after notice. Increases for existing renewals require notice and, where law requires, consent. You may cancel before the new price takes effect.",
    tr: "Gelecek fiyatlar bildirimden sonra değişebilir. Mevcut yenilemelerdeki artışlar bildirim ve yasaların gerektirdiği yerde onay ister. Yeni fiyat yürürlüğe girmeden iptal edebilirsiniz.",
  },
  healthWarningShort: {
    en: "Kaify is not medical advice. Stop if you feel unwell and seek professional help. 16+ only.",
    tr: "Kaify tıbbi tavsiye değildir. Kendinizi kötü hissederseniz durun ve profesyonel yardım alın. Yalnızca 16+.",
  },
  paymentLinks: {
    buyerTerms: PAYMENT_BUYER_TERMS_URL,
    refundPolicy: REFUND_PATH,
    privacy: PAYMENT_PRIVACY_URL,
  },
} as const;

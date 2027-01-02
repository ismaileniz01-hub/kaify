/**
 * Deterministic localized AI/system copy. Never spend an LLM call to translate errors.
 */

import { resolveLocale } from "@/lib/i18n/dictionary";
import { serverCopy } from "@/lib/i18n/server-copy";

export type AiCopyKey =
  | "quota_text"
  | "quota_maya_photo"
  | "quota_leo_photo"
  | "quota_generic"
  | "chat_failed"
  | "message_not_saved"
  | "reply_not_saved"
  | "history_failed"
  | "invalid_coach"
  | "injection_blocked"
  | "canary_blocked"
  | "low_quality_image"
  | "bad_analysis_output"
  | "ai_unconfigured"
  | "ai_timeout"
  | "ai_upstream"
  | "ai_bad_output"
  | "team_plan"
  | "team_week_exists"
  | "team_start_first"
  | "team_fallback"
  | "schema_failed"
  | "coach_retry";

/** English and Turkish only. Every other language comes from i18n/copy/server.json. */
const COPY: Record<"en" | "tr", Record<AiCopyKey, string>> = {
  en: {
    quota_text: "Your message limit is used up for now. Upgrade your plan to continue.",
    quota_maya_photo: "Your daily photo analysis limit is used up. Try again tomorrow or upgrade.",
    quota_leo_photo: "Your weekly photo analysis limit is used up. Upgrade to continue.",
    quota_generic: "Your usage limit is used up.",
    chat_failed: "Sorry — that was a technical error on our side. We'll fix it as soon as we can. Please try again in a moment.",
    message_not_saved: "Sorry — your message didn't save because of a technical error. We'll fix it as soon as we can. Please try again.",
    reply_not_saved: "Sorry — the reply didn't save because of a technical error. We'll fix it as soon as we can. Please try again.",
    history_failed: "Sorry — chat history didn't load because of a technical error. We'll fix it as soon as we can.",
    invalid_coach: "Invalid coach.",
    injection_blocked: "This message did not pass the safety check. Please stay on fitness and health topics.",
    canary_blocked: "This reply was stopped for safety. Please rephrase your question.",
    low_quality_image: "This photo isn't clear enough. Please upload a sharper photo in better light, with the meal or your body fully in frame.",
    bad_analysis_output: "Sorry — we couldn't read that analysis because of a technical error. We'll fix it as soon as we can. Please try the photo again in a moment.",
    ai_unconfigured: "Sorry — coaching is briefly unavailable because of a technical error. We'll fix it as soon as we can.",
    ai_timeout: "Sorry — that took too long because of a technical error. We'll fix it as soon as we can. Please try again in a moment.",
    ai_upstream: "Sorry — we couldn't reach the coach because of a technical error. We'll fix it as soon as we can. Please try again in a moment.",
    ai_bad_output: "Sorry — the coach's reply failed because of a technical error. We'll fix it as soon as we can. Please try again in a moment.",
    team_plan: "Team chat is available on Pro and Deluxe plans.",
    team_week_exists: "This week's team meeting already happened.",
    team_start_first: "Start the team meeting first.",
    team_fallback: "Great week — keep going.",
    schema_failed: "The structured reply could not be validated.",
    coach_retry: "Sorry — that was a technical error on our side. We'll fix it as soon as we can. Please try again in a moment.",
  },
  tr: {
    quota_text: "Mesaj limitin şimdilik doldu. Devam etmek için planını yükseltebilirsin.",
    quota_maya_photo: "Günlük fotoğraf analiz hakkın doldu. Yarın tekrar deneyebilir ya da planını yükseltebilirsin.",
    quota_leo_photo: "Haftalık fotoğraf analiz hakkın doldu. Planını yükselterek devam edebilirsin.",
    quota_generic: "Kullanım limitin doldu.",
    chat_failed: "Özür dilerim, bu bizim tarafta teknik bir hataydı. En kısa sürede düzelteceğiz. Birazdan tekrar dener misin?",
    message_not_saved: "Özür dilerim, mesajın teknik bir hata yüzünden kaydedilemedi. En kısa sürede düzelteceğiz. Lütfen tekrar dene.",
    reply_not_saved: "Özür dilerim, yanıt teknik bir hata yüzünden kaydedilemedi. En kısa sürede düzelteceğiz. Lütfen tekrar dene.",
    history_failed: "Özür dilerim, sohbet geçmişi teknik bir hata yüzünden açılmadı. En kısa sürede düzelteceğiz.",
    invalid_coach: "Böyle bir koç yok.",
    injection_blocked: "Bu mesaj güvenlik kontrolünden geçmedi. Antrenman, beslenme ve sağlık üzerine sorabilirsin.",
    canary_blocked: "Bu yanıt güvenlik nedeniyle durduruldu. Soruyu biraz farklı sorar mısın?",
    low_quality_image: "Fotoğraf yeterince net değil. Lütfen daha aydınlık bir yerde, öğün ya da vücudun kadrajda tam görünecek şekilde daha net bir fotoğraf yükle.",
    bad_analysis_output: "Özür dilerim, analizi teknik bir hata yüzünden okuyamadık. En kısa sürede düzelteceğiz. Birazdan fotoğrafı tekrar dener misin?",
    ai_unconfigured: "Özür dilerim, koçluk teknik bir hata yüzünden kısa süre kullanılamıyor. En kısa sürede düzelteceğiz.",
    ai_timeout: "Özür dilerim, bu işlem teknik bir hata yüzünden çok uzun sürdü. En kısa sürede düzelteceğiz. Birazdan tekrar dener misin?",
    ai_upstream: "Özür dilerim, koça teknik bir hata yüzünden ulaşamadık. En kısa sürede düzelteceğiz. Birazdan tekrar dener misin?",
    ai_bad_output: "Özür dilerim, koçun yanıtı teknik bir hata yüzünden oluşmadı. En kısa sürede düzelteceğiz. Birazdan tekrar dener misin?",
    team_plan: "Takım sohbeti Pro ve Deluxe planlarda kullanılabilir.",
    team_week_exists: "Bu haftanın takım toplantısı zaten yapıldı.",
    team_start_first: "Önce takım toplantısını başlat.",
    team_fallback: "Harika bir hafta, böyle devam et.",
    schema_failed: "Yapılandırılmış yanıt doğrulanamadı.",
    coach_retry: "Özür dilerim, bu bizim tarafta teknik bir hataydı. En kısa sürede düzelteceğiz. Birazdan tekrar dener misin?",
  },
};

export function aiCopy(locale: string | null | undefined, key: AiCopyKey): string {
  const loc = resolveLocale(locale);
  if (loc === "tr") return COPY.tr[key];
  return serverCopy(loc, `ai.${key}`) ?? COPY.en[key];
}

import { acceptLanguageTags } from "@/lib/i18n/accept-language";
import { detectLangFromTags } from "@/lib/i18n/detect-lang";

/**
 * The page a person sees when their page loads are rate limited. It is built in
 * middleware, before any dictionary loads, so it carries its own short copy.
 */
type Copy = { title: string; body: string; action: string };

const COPY: Record<string, Copy> = {
  en: { title: "Too many requests", body: "Please wait a moment, then try again.", action: "Try again" },
  tr: { title: "Çok hızlı gidiyorsun", body: "Biraz bekle, sonra tekrar dene.", action: "Tekrar dene" },
  de: { title: "Zu viele Anfragen", body: "Warte einen Moment und versuche es dann erneut.", action: "Erneut versuchen" },
  fr: { title: "Trop de requêtes", body: "Attends un instant, puis réessaie.", action: "Réessayer" },
  es: { title: "Demasiadas solicitudes", body: "Espera un momento e inténtalo de nuevo.", action: "Reintentar" },
  it: { title: "Troppe richieste", body: "Aspetta un attimo, poi riprova.", action: "Riprova" },
  ar: { title: "طلبات كثيرة جدًا", body: "انتظر لحظة ثم حاول مرة أخرى.", action: "إعادة المحاولة" },
};

export function rateLimitedHtml(storedLang: string | undefined, acceptLanguage: string | null): string {
  const lang = detectLangFromTags([...(storedLang ? [storedLang] : []), ...acceptLanguageTags(acceptLanguage)]);
  const code = lang in COPY ? lang : (lang.split("-")[0] ?? "en");
  const shown = code in COPY ? code : "en";
  const { title, body, action } = COPY[shown];
  const dir = shown === "ar" ? "rtl" : "ltr";
  return `<!doctype html><html lang="${shown}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title} — Kaify Ai</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#07050d;color:#e4e4e7;font:16px/1.5 system-ui,sans-serif;text-align:center}main{padding:24px}h1{font-size:24px;margin:0 0 8px}p{margin:0 0 24px;color:#b4b0c2}a{display:inline-block;padding:12px 24px;border-radius:14px;background:#6d28d9;color:#fff;font-weight:600;text-decoration:none}</style></head><body><main><h1>${title}</h1><p>${body}</p><a href="">${action}</a></main></body></html>`;
}

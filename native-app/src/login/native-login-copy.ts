import type { LangCode } from "@/lib/lang-context-types";
import { detectLangFromNavigator } from "@/lib/i18n/detect-lang";
import type { KaiLines } from "@/components/kai-stage/kai-engine";
import type { KaiStageLabels } from "@/components/kai-stage/KaiStage";
import LOCALES from "./native-login-copy.locales.json";

type NativeLoginCopy = {
  checkEmail: string;
  enterCodeSignup: string;
  enterCodeLogin: string;
  changeEmail: string;
  inboxHint: string;
  codeLabel: string;
  verifying: string;
  createAccount: string;
  signIn: string;
  codeExpires: string;
  subtitle: string;
  haveAccount: string;
  newUserHint: string;
  emailPlaceholder: string;
  acceptTermsPrefix: string;
  terms: string;
  and: string;
  privacy: string;
  aiConsent: string;
  byContinuing: string;
  termsOfService: string;
  sending: string;
  sendVerify: string;
  sendLogin: string;
  or: string;
  password: string;
  signingIn: string;
  signInPassword: string;
  createAnAccount: string;
  preparing: string;
  continueApple: string;
  continueGoogle: string;
  socialFailed: string;
  resendCode: string;
  networkError: string;
  badResponse: string;
  resendCooldown: string;
  rateLimited: string;
  securityFailed: string;
  authUnavailable: string;
  invalidEmail: string;
  invalidCode: string;
  invalidCredentials: string;
  enterEmailPassword: string;
  sendFailed: string;
  verifyFailed: string;
  signInFailed: string;
  sessionNotReturned: string;
  handoffFailed: string;
  membershipRequired: string;
  accountNotFound: string;
  subscriptionEnded: string;
  kai: {
    title: string;
    lines: KaiLines;
    labels: KaiStageLabels;
    noAccountKicker: string;
    noAccountTitle: string;
    expiredKicker: string;
    expiredTitle: string;
    noPlanKicker: string;
    noPlanTitle: string;
    tryOther: string;
    otherAccount: string;
  };
};

const EN: NativeLoginCopy = {
  checkEmail: "Check your email",
  enterCodeSignup: "Enter the code to finish creating your account.",
  enterCodeLogin: "Enter the 6-digit code from your email.",
  changeEmail: "Change email",
  inboxHint: "Check your inbox for a 6-digit code (email is in English).",
  codeLabel: "6-digit code",
  verifying: "Verifying…",
  createAccount: "Create account",
  signIn: "Sign in",
  codeExpires: "The code expires in a few minutes",
  subtitle: "4 coaches. One team. Designed for you.",
  haveAccount: "Already have an account?",
  newUserHint:
    "New to Kaify Ai? Create your account at kaifyai.org, then return here to sign in.",
  emailPlaceholder: "Your email address",
  acceptTermsPrefix: "I accept the",
  terms: "Terms",
  and: "and",
  privacy: "Privacy Policy",
  aiConsent:
    "I explicitly consent to AI processing of fitness and health data. I can withdraw this optional consent later.",
  byContinuing: "By continuing, you agree to our",
  termsOfService: "Terms of Service",
  sending: "Sending…",
  sendVerify: "Send verification code",
  sendLogin: "Send login code",
  or: "or",
  password: "Password",
  signingIn: "Signing in…",
  signInPassword: "Sign in with password",
  createAnAccount: "Create an account",
  preparing: "Preparing sign-in…",
  continueApple: "Continue with Apple",
  continueGoogle: "Continue with Google",
  socialFailed: "Apple or Google sign-in did not finish. Try again.",
  resendCode: "Resend code",
  networkError: "Connection error. Check your internet and try again.",
  badResponse: "Could not read the server response. Please try again.",
  resendCooldown: "Please wait a moment before requesting a new code.",
  rateLimited: "Too many requests. Please wait a moment.",
  securityFailed: "Security check failed. Please try again.",
  authUnavailable: "Sign-in is unavailable right now. Please try again later.",
  invalidEmail: "Enter a valid email address.",
  invalidCode: "Invalid or expired code. Please try again.",
  invalidCredentials: "Invalid email or password.",
  enterEmailPassword: "Enter your email and password.",
  sendFailed: "Could not send the code. Please try again.",
  verifyFailed: "Verification failed. Please try again.",
  signInFailed: "Sign-in failed. Please try again.",
  sessionNotReturned: "Sign-in finished on the server but the app session did not come back. Please try again.",
  handoffFailed: "Signed in, but the session could not be handed over. Check your internet and try again.",
  membershipRequired: "This app is for members. Create your account and subscribe at kaifyai.org, then sign in here.",
  accountNotFound: "No Kaify account uses this email, so we didn't send a code. Create your account at kaifyai.org first.",
  subscriptionEnded: "Your subscription has ended, so we signed you out. Once your payment goes through, sign in again with the same email.",
  kai: {
    title: "Welcome back.",
    lines: {
      hello: "Hi, I'm Kai. Welcome back.",
      typeEmail: "Type your email, I'll handle the rest.",
      emailOk: "Got it.",
      checking: "Let me check…",
      codeSent: "Found you. Your code is on its way.",
      notLooking: "I'm not looking.",
      wrong: "That didn't work. Let's try again.",
      success: "You're in. Let's go!",
      noAccount: "I don't know this email. Create your account at kaifyai.org first.",
      expired: "Your subscription has ended. Once it's renewed, we'll carry on.",
      signup: "A new teammate! Let's set up your account.",
      wake: "I'm here! Just resting my eyes.",
      poke: ["Ready to warm up.", "Alex, Maya, Leo and me. One team."],
    },
    labels: { pulse: "PULSE", coaches: "COACHES", online: "online", tagline: "Four coaches. One team.", tap: "TAP TO START", skip: "SKIP" },
    noAccountKicker: "NO ACCOUNT FOUND",
    noAccountTitle: "This email isn't registered.",
    expiredKicker: "SUBSCRIPTION ENDED",
    expiredTitle: "We miss you.",
    noPlanKicker: "NO ACTIVE PLAN",
    noPlanTitle: "Your account has no plan yet.",
    tryOther: "Try another email",
    otherAccount: "Sign in with another account",
  },
};

const TR: NativeLoginCopy = {
  checkEmail: "E-postanı kontrol et",
  enterCodeSignup: "Hesabı oluşturmak için kodu gir.",
  enterCodeLogin: "E-postandaki 6 haneli kodu gir.",
  changeEmail: "E-postayı değiştir",
  inboxHint: "Gelen kutusunda 6 haneli kodu ara (e-posta İngilizce olabilir).",
  codeLabel: "6 haneli kod",
  verifying: "Doğrulanıyor…",
  createAccount: "Hesap oluştur",
  signIn: "Giriş yap",
  codeExpires: "Kod birkaç dakika içinde geçersiz olur",
  subtitle: "4 koç. Tek takım. Sana göre.",
  haveAccount: "Zaten hesabın var mı?",
  newUserHint:
    "Kaify Ai yeni misin? Hesabını kaifyai.org’da oluştur, sonra buradan giriş yap.",
  emailPlaceholder: "E-posta adresin",
  acceptTermsPrefix: "Kabul ediyorum:",
  terms: "Koşullar",
  and: "ve",
  privacy: "Gizlilik Politikası",
  aiConsent:
    "Antrenman ve sağlık verilerimin yapay zeka ile işlenmesine açıkça onay veriyorum. Bu isteğe bağlı onayı sonra geri alabilirim.",
  byContinuing: "Devam ederek şunları kabul edersin:",
  termsOfService: "Kullanım Koşulları",
  sending: "Gönderiliyor…",
  sendVerify: "Doğrulama kodu gönder",
  sendLogin: "Giriş kodu gönder",
  or: "veya",
  password: "Şifre",
  signingIn: "Giriş yapılıyor…",
  signInPassword: "Şifre ile giriş yap",
  createAnAccount: "Hesap oluştur",
  preparing: "Giriş hazırlanıyor…",
  continueApple: "Apple ile devam et",
  continueGoogle: "Google ile devam et",
  socialFailed: "Apple veya Google girişi tamamlanmadı. Tekrar dene.",
  resendCode: "Kodu tekrar gönder",
  networkError: "Bağlantı hatası. İnternetini kontrol edip tekrar dene.",
  badResponse: "Sunucu yanıtı okunamadı. Lütfen tekrar dene.",
  resendCooldown: "Yeni kod istemeden önce lütfen biraz bekle.",
  rateLimited: "Çok hızlı istek gönderdin. Lütfen biraz bekle.",
  securityFailed: "Güvenlik doğrulaması başarısız. Lütfen tekrar dene.",
  authUnavailable: "Kimlik doğrulama şu an kullanılamıyor. Lütfen sonra tekrar dene.",
  invalidEmail: "Geçerli bir e-posta adresi gir.",
  invalidCode: "Kod geçersiz veya süresi dolmuş. Lütfen tekrar dene.",
  invalidCredentials: "E-posta veya şifre hatalı.",
  enterEmailPassword: "E-postanı ve şifreni gir.",
  sendFailed: "Kod gönderilemedi. Lütfen tekrar dene.",
  verifyFailed: "Doğrulama başarısız. Lütfen tekrar dene.",
  signInFailed: "Giriş başarısız. Lütfen tekrar dene.",
  sessionNotReturned: "Sunucu girişi tamamladı ama uygulama oturumu dönmedi. Lütfen tekrar dene.",
  handoffFailed: "Giriş tamamlandı ama oturum aktarılamadı. İnternetini kontrol edip tekrar dene.",
  membershipRequired: "Bu uygulama üyeler içindir. Hesabını kaifyai.org’da oluşturup abone ol, sonra buradan giriş yap.",
  accountNotFound: "Bu e-postayla açılmış bir Kaify hesabı yok, bu yüzden kod göndermedik. Önce kaifyai.org’da hesabını oluştur.",
  subscriptionEnded: "Aboneliğin sona erdi, bu yüzden oturumunu kapattık. Ödemen yenilenince aynı e-postayla tekrar giriş yapabilirsin.",
  kai: {
    title: "Tekrar hoş geldin.",
    lines: {
      hello: "Selam, ben Kai. Tekrar hoş geldin.",
      typeEmail: "E-postanı yaz, gerisi bende.",
      emailOk: "Tamamdır.",
      checking: "Bir bakayım…",
      codeSent: "Buldum. Kodun yolda.",
      notLooking: "Bakmıyorum.",
      wrong: "Olmadı. Bir daha deneyelim.",
      success: "İçeridesin. Hadi başlayalım!",
      noAccount: "Bu e-postayı tanımıyorum. Önce kaifyai.org'da hesap açalım.",
      expired: "Aboneliğin sona ermiş. Yenilenince kaldığımız yerden devam ederiz.",
      signup: "Yeni bir takım arkadaşı! Hesabını açalım.",
      wake: "Buradayım! Sadece gözlerimi dinlendiriyordum.",
      poke: ["Isınmaya hazırım.", "Alex, Maya, Leo ve ben. Tek takım."],
    },
    labels: { pulse: "NABIZ", coaches: "KOÇLAR", online: "çevrimiçi", tagline: "Dört koç. Tek takım.", tap: "BAŞLAMAK İÇİN DOKUN", skip: "GEÇ" },
    noAccountKicker: "HESAP BULUNAMADI",
    noAccountTitle: "Bu e-posta kayıtlı değil.",
    expiredKicker: "ABONELİK SONA ERDİ",
    expiredTitle: "Seni özledik.",
    noPlanKicker: "AKTİF PLAN YOK",
    noPlanTitle: "Hesabında henüz bir plan yok.",
    tryOther: "Başka bir e-posta dene",
    otherAccount: "Başka bir hesapla giriş yap",
  },
};

export function nativeLoginCopy(lang: LangCode | "tr" | "en"): NativeLoginCopy {
  if (lang === "tr") return TR;
  return (LOCALES as unknown as Record<string, NativeLoginCopy>)[lang] ?? EN;
}

/** Copy in the device language (K-113: errors were hard-coded Turkish). */
export function deviceLoginCopy(): NativeLoginCopy {
  return nativeLoginCopy(detectLangFromNavigator());
}

export type NativeAuthPurpose = "send" | "verify" | "password";

/** Maps a Kaify API error code to device-language copy; never shows raw server text. */
export function nativeAuthErrorMessage(
  code: string | undefined,
  purpose: NativeAuthPurpose,
  copy: NativeLoginCopy = deviceLoginCopy(),
): string {
  switch (code) {
    case "NETWORK_ERROR":
      return copy.networkError;
    case "BAD_RESPONSE":
      return copy.badResponse;
    case "OTP_RESEND_COOLDOWN":
      return copy.resendCooldown;
    case "ACCOUNT_NOT_FOUND":
      return copy.accountNotFound;
    case "RATE_LIMITED":
      return copy.rateLimited;
    case "FORBIDDEN":
      return copy.securityFailed;
    case "SERVICE_UNAVAILABLE":
      return copy.authUnavailable;
    case "UNAUTHORIZED":
    case "VALIDATION_ERROR":
      if (purpose === "send") return copy.invalidEmail;
      return purpose === "verify" ? copy.invalidCode : copy.invalidCredentials;
    default:
      if (purpose === "send") return copy.sendFailed;
      return purpose === "verify" ? copy.verifyFailed : copy.signInFailed;
  }
}

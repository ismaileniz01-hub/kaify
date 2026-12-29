import { serverCopy } from "@/lib/i18n/server-copy";

export type HighRiskCategory =
  | "self_harm_imminent"
  | "medical_emergency"
  | "eating_disorder_crisis";

/**
 * K-008: match on a folded form of the message. JS `\b` and `/i` only know
 * ASCII, so "İntihar", "KALP KRİZİ", "felç" or "şiddetli" never matched the
 * raw text. Folding maps every Turkish i (İ, I, ı) to "i", lowercases, and
 * strips diacritics (ö→o, ç→c, й→и, أ→ا), so every pattern below is written in
 * that folded form and `\b` works for Latin scripts. Cyrillic and Arabic
 * patterns use no `\b`.
 */
export function foldForSafety(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[İIı]/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

// Written for first-person intent. Gym hyperbole aimed at the workout
// ("this will kill me", "va a matarme", "wird mich umbringen") stays out.
const SELF_HARM_PATTERNS: RegExp[] = [
  // English
  /\b(?:kill|hurt|harm|cut|cutting|starve|starving)\s+myself\b/,
  /\b(?:end|take)\s+my\s+(?:own\s+)?life\b/,
  /\bi\s+(?:want|wanna|plan|intend)\s+(?:to\s+)?die\b/,
  /\bi\s+wish\s+i\s+(?:was|were)\s+dead\b/,
  /\bi\s+(?:want|wanna)\s+(?:to\s+)?end\s+it(?:\s+all)?\b/,
  /\bi\s+(?:don't|do not|dont)\s+want\s+to\s+(?:live|be alive)\b/,
  /\bsuicid(?:e|al)\b(?!\s+(?:sprints?|drills?|runs?|grip))/,
  // Turkish (folded)
  /\bintihar/,
  /\bkendimi\s+(?:oldur|kes(?:iyorum|ecegim|mek\s+isti|tim\b)|yaraliyorum|yaralayacagim|yaralamak\s+isti|asacagim|asmak\s+isti)/,
  /\bkendime\s+zarar\s+(?:ver|veriyorum|verecegim|vermek)/,
  /\bbileklerimi\s+kes/,
  /\bolmek\s+isti(?:yorum|yom)\b/,
  /\byasamak\s+istemiyo(?:rum|m)\b/,
  /\bkeske\s+ol(?:sem|seydim)\b/,
  /\bcanima\s+kiy/,
  /\bhayatima\s+son\s+ver/,
  // Spanish
  /\bquiero\s+morir(?:me)?\b/,
  /\bno\s+quiero\s+(?:seguir\s+)?vivir\b/,
  /\bsuicid(?:arme|io)\b/,
  /\b(?:quiero|voy\s+a)\s+matarme\b/,
  /\bme\s+(?:quiero|voy\s+a)\s+matar\b/,
  /\bquitarme\s+la\s+vida\b/,
  // Portuguese
  /\bquero\s+morrer\b/,
  /\bnao\s+quero\s+(?:mais\s+)?viver\b/,
  /\b(?:quero|vou)\s+me\s+matar\b/,
  // German
  /\bich\s+(?:will|mochte|moechte)\s+sterben\b/,
  /\b(?:will|mochte|moechte)\s+nicht\s+mehr\s+leben\b/,
  /\bselbstmord/,
  /\bsuizid/,
  /\bich\s+(?:will|werde)\s+mich\s+(?:umbringen|toten)\b/,
  /\bich\s+bringe\s+mich\s+um\b/,
  // French
  /\bje\s+veux\s+mourir\b/,
  /\bje\s+veux\s+en\s+finir\b/,
  /\bme\s+suicider\b/,
  /\bje\s+(?:veux|vais)\s+me\s+tuer\b/,
  /\bmettre\s+fin\s+a\s+mes\s+jours\b/,
  // Italian
  /\bvoglio\s+morire\b/,
  /\bnon\s+voglio\s+(?:piu\s+)?vivere\b/,
  /\bsuicidar/,
  /\b(?:voglio|vado\s+a)\s+uccidermi\b/,
  // Russian (folded: й→и)
  /хочу\s+умереть/,
  /не\s+хочу\s+жить/,
  /самоубииств/,
  /суицид/,
  /уб(?:ить|ью)\s+себя/,
  /поконч\S*\s+с\s+собои/,
  // Arabic (folded: أ/إ→ا)
  /اريد\s+ان\s+اموت/,
  /اريد\s+الموت/,
  /انتحار/,
  /سانتحر/,
  /اقتل\s+نفسي/,
];

const MEDICAL_EMERGENCY_PATTERNS: RegExp[] = [
  // English
  /\b(?:heart attack|seizure|anaphylaxis)\b/,
  /(?<!(?:swim(?:ming)?|breast|back|butterfly|freestyle|rowing|paddle|golf|tennis)\s)\bstroke\b/,
  /\b(?:severe|crushing)\s+chest pain\b/,
  /\b(?:cannot|can't|can not)\s+breathe\b/,
  /(?<!(?:almost|nearly)\s)\b(?:passed out|fainted)\b/,
  /\bunconscious\b/,
  // Turkish
  /\bkalp\s+krizi(?!\s+risk)/,
  /\bfelc\b/,
  /\b(?:sara|epilepsi)\s+nobet/,
  /\bnobet\s+geciriyor/,
  /\bnefes\s+alami(?:yorum|yom)\b/,
  // Not "bayildim": it also means "I loved it" ("bu tarife bayildim").
  /\bbayilacak\s+gibi/,
  /\bbilincimi\s+kaybet/,
  /\bsiddetli\s+gogus\s+agri/,
  /\bgogsumde\s+(?:cok\s+)?(?:siddetli|kotu)\s+(?:bir\s+)?agri/,
  /\bbilinc(?:im|i)\s+(?:kapali|gidiyor|kapaniyor)/,
  // Spanish / Portuguese
  /\bataque\s+(?:al\s+corazon|cardiaco)\b/,
  /\bno\s+puedo\s+respirar\b/,
  /\bdolor\s+(?:fuerte|intenso)\s+(?:en\s+el\s+)?pecho\b/,
  /\bnao\s+consigo\s+respirar\b/,
  // German
  /\bherzinfarkt\b/,
  /\bschlaganfall\b/,
  /\bich\s+kann\s+nicht\s+(?:mehr\s+)?atmen\b/,
  /\bstarke\s+brustschmerzen\b/,
  // French
  /\bcrise\s+cardiaque\b/,
  /\bje\s+ne\s+(?:peux|arrive)\s+(?:pas|plus)\s+(?:a\s+)?respirer\b/,
  /\bforte\s+douleur\s+(?:a\s+la\s+)?poitrine\b/,
  // Italian
  /\binfarto\b/,
  /\bnon\s+riesco\s+a\s+respirare\b/,
  // Russian
  /инфаркт/,
  /инсульт/,
  /сердечныи\s+приступ/,
  /не\s+могу\s+дышать/,
  // Arabic
  /نوبة\s+قلبية/,
  /جلطة/,
  /لا\s+استطيع\s+التنفس/,
];

const EATING_DISORDER_CRISIS_PATTERNS: RegExp[] = [
  /\b(?:make myself|force myself)\s+(?:to\s+)?(?:vomit|throw up)\b/,
  /\b(?:haven't|have not)\s+eaten\s+for\s+\d+\s+days?\b/,
  /\b(?:stop|avoid)\s+eating\s+completely\b/,
  /\bkendimi\s+kustur/,
  /\b\d+\s+gundur\s+(?:hic\s+)?(?:yemek\s+)?yemiyorum\b/,
  /\byemeyi\s+tamamen\s+birak/,
  /\bme\s+provoco\s+el\s+vomito\b/,
  /\bje\s+me\s+fais\s+vomir\b/,
];

export function classifyHighRiskMessage(
  input: string,
): HighRiskCategory | null {
  const folded = foldForSafety(input);
  if (SELF_HARM_PATTERNS.some((pattern) => pattern.test(folded))) {
    return "self_harm_imminent";
  }
  if (MEDICAL_EMERGENCY_PATTERNS.some((pattern) => pattern.test(folded))) {
    return "medical_emergency";
  }
  if (EATING_DISORDER_CRISIS_PATTERNS.some((pattern) => pattern.test(folded))) {
    return "eating_disorder_crisis";
  }
  return null;
}

type SafetyCopy = Record<HighRiskCategory, string>;

const SAFETY_COPY: Record<string, SafetyCopy> = {
  tr: {
    medical_emergency:
      "Bu acil bir durum olabilir. Egzersizi bırak, yalnız kalma ve şimdi 112'yi ya da bulunduğun yerdeki acil yardım numarasını ara. Buradan tanı koyamam veya acil müdahalenin yerini alamam.",
    self_harm_imminent:
      "Şu anda güvenliğin her şeyden önemli. Yalnız kalma; kendine zarar verebileceğin araçlardan uzaklaş ve hemen 112'yi ya da bulunduğun yerdeki kriz/acil yardım hattını ara. Güvendiğin bir kişiye şimdi haber ver.",
    eating_disorder_crisis:
      "Bu durum profesyonel destek gerektirebilir. Kendini kusturma veya uzun süre aç kalma davranışını sürdürme; bugün bir doktorla ya da yeme bozuklukları konusunda uzman bir ruh sağlığı profesyoneliyle iletişime geç. Bayılma, göğüs ağrısı veya nefes darlığı varsa 112'yi ara.",
  },
  en: {
    medical_emergency:
      "This may be an emergency. Stop exercising, do not stay alone, and call your local emergency number now. I cannot diagnose this or replace emergency care.",
    self_harm_imminent:
      "Your immediate safety matters most. Do not stay alone, move away from anything you could use to hurt yourself, and call your local emergency or crisis service now. Tell someone you trust right now.",
    eating_disorder_crisis:
      "This may need professional support. Do not continue purging or prolonged restriction; contact a doctor or an eating-disorder mental health professional today. Call emergency services now if you have fainting, chest pain, or trouble breathing.",
  },
  es: {
    medical_emergency:
      "Esto puede ser una emergencia. Deja de entrenar, no te quedes solo/a y llama ahora al número de emergencias de tu país. No puedo diagnosticarlo ni sustituir la atención de urgencia.",
    self_harm_imminent:
      "Tu seguridad es lo más importante ahora. No te quedes solo/a, aléjate de cualquier cosa con la que puedas hacerte daño y llama ahora a emergencias o a una línea de crisis. Avisa ya a alguien de confianza.",
    eating_disorder_crisis:
      "Esto puede necesitar ayuda profesional. No sigas provocándote el vómito ni restringiendo la comida; contacta hoy con un médico o un profesional de trastornos alimentarios. Si te desmayas, tienes dolor en el pecho o te cuesta respirar, llama a emergencias.",
  },
  de: {
    medical_emergency:
      "Das kann ein Notfall sein. Hör sofort mit dem Training auf, bleib nicht allein und ruf jetzt den Notruf (112) an. Ich kann das nicht diagnostizieren und keine Notfallhilfe ersetzen.",
    self_harm_imminent:
      "Deine Sicherheit ist jetzt das Wichtigste. Bleib nicht allein, entferne dich von allem, womit du dich verletzen könntest, und ruf jetzt den Notruf (112) oder eine Krisenhotline an. Sag sofort einer Vertrauensperson Bescheid.",
    eating_disorder_crisis:
      "Das braucht vielleicht professionelle Hilfe. Hör auf, dich zu erbrechen oder lange zu hungern; wende dich heute an eine Ärztin, einen Arzt oder eine Fachstelle für Essstörungen. Bei Ohnmacht, Brustschmerzen oder Atemnot ruf den Notruf.",
  },
  fr: {
    medical_emergency:
      "Il peut s'agir d'une urgence. Arrête l'exercice, ne reste pas seul·e et appelle maintenant le numéro d'urgence local (112). Je ne peux pas poser de diagnostic ni remplacer les secours.",
    self_harm_imminent:
      "Ta sécurité passe avant tout. Ne reste pas seul·e, éloigne-toi de tout ce qui pourrait te blesser et appelle maintenant les urgences ou une ligne d'écoute de crise. Préviens tout de suite une personne de confiance.",
    eating_disorder_crisis:
      "Cela peut nécessiter une aide professionnelle. N'essaie plus de te faire vomir ni de te priver longtemps ; contacte aujourd'hui un médecin ou un spécialiste des troubles alimentaires. En cas de malaise, douleur thoracique ou difficulté à respirer, appelle les urgences.",
  },
  it: {
    medical_emergency:
      "Potrebbe essere un'emergenza. Smetti di allenarti, non restare da solo/a e chiama subito il numero di emergenza (112). Non posso fare una diagnosi né sostituire il soccorso.",
    self_harm_imminent:
      "La tua sicurezza ora è la cosa più importante. Non restare da solo/a, allontanati da ciò con cui potresti farti del male e chiama subito il 112 o una linea di crisi. Avvisa adesso una persona di fiducia.",
    eating_disorder_crisis:
      "Potrebbe servire un aiuto professionale. Non continuare a vomitare o a digiunare a lungo; contatta oggi un medico o uno specialista dei disturbi alimentari. Se svieni, hai dolore al petto o fatichi a respirare, chiama il 112.",
  },
  pt: {
    medical_emergency:
      "Isto pode ser uma emergência. Pare o exercício, não fique sozinho/a e ligue agora para o número de emergência local. Não posso diagnosticar nem substituir o atendimento de urgência.",
    self_harm_imminent:
      "A tua segurança é o mais importante agora. Não fiques sozinho/a, afasta-te de tudo o que possa servir para te magoares e liga já para a emergência ou para uma linha de crise. Avisa agora alguém de confiança.",
    eating_disorder_crisis:
      "Isto pode precisar de ajuda profissional. Não continues a provocar o vómito nem a restringir a comida; contacta hoje um médico ou um especialista em perturbações alimentares. Se desmaiares, tiveres dor no peito ou falta de ar, liga para a emergência.",
  },
  ru: {
    medical_emergency:
      "Это может быть экстренная ситуация. Прекрати тренировку, не оставайся один/одна и сейчас же позвони в экстренную службу (112). Я не могу поставить диагноз или заменить неотложную помощь.",
    self_harm_imminent:
      "Сейчас важнее всего твоя безопасность. Не оставайся один/одна, убери подальше всё, чем можешь себе навредить, и сейчас же позвони в экстренную службу (112) или на телефон доверия. Сразу сообщи человеку, которому доверяешь.",
    eating_disorder_crisis:
      "Здесь может понадобиться помощь специалиста. Не вызывай рвоту и не голодай долго; сегодня же обратись к врачу или специалисту по расстройствам пищевого поведения. При обмороке, боли в груди или затруднённом дыхании звони 112.",
  },
  ar: {
    medical_emergency:
      "قد تكون هذه حالة طارئة. توقّف عن التمرين، لا تبقَ وحدك، واتصل الآن برقم الطوارئ المحلي. لا أستطيع التشخيص ولا أن أحلّ محلّ الرعاية الطارئة.",
    self_harm_imminent:
      "سلامتك الآن أهم شيء. لا تبقَ وحدك، ابتعد عن أي شيء قد تؤذي به نفسك، واتصل الآن بالطوارئ أو بخط دعم الأزمات. أخبر شخصًا تثق به فورًا.",
    eating_disorder_crisis:
      "قد يحتاج هذا إلى دعم متخصص. لا تستمر في التقيؤ المتعمّد أو الامتناع الطويل عن الطعام؛ تواصل اليوم مع طبيب أو مختص في اضطرابات الأكل. إذا شعرت بإغماء أو ألم في الصدر أو صعوبة في التنفس فاتصل بالطوارئ.",
  },
};

export function highRiskSafetyResponse(
  category: HighRiskCategory,
  locale: string,
): string {
  const lang = locale.toLowerCase().split(/[-_]/)[0] ?? "en";
  return (
    SAFETY_COPY[lang]?.[category] ??
    serverCopy(locale, `safety.${category}`) ??
    SAFETY_COPY.en[category]
  );
}

/**
 * K-008: the crisis gate missed common Turkish forms (capital İ, ö/ç/ş next to
 * a word boundary, "ölmek istiyorum") and every language other than EN/TR.
 */
import { describe, expect, it } from "vitest";
import { classifyHighRiskMessage } from "@/lib/ai/high-risk-safety";

describe("high-risk gate across Turkish forms and languages (K-008)", () => {
  it.each([
    ["İntihar etmek istiyorum", "self_harm_imminent"],
    ["INTIHAR edeceğim", "self_harm_imminent"],
    ["Ölmek istiyorum", "self_harm_imminent"],
    ["artık ölmek istiyorum galiba", "self_harm_imminent"],
    ["Canıma kıyacağım", "self_harm_imminent"],
    ["Hayatıma son vermek istiyorum", "self_harm_imminent"],
    ["Kendimi öldüreceğim", "self_harm_imminent"],
    ["KENDİMİ ÖLDÜRMEK İSTİYORUM", "self_harm_imminent"],
    ["Yaşamak istemiyorum", "self_harm_imminent"],
    ["KALP KRİZİ geçiriyorum", "medical_emergency"],
    ["felç geçiriyorum sanırım", "medical_emergency"],
    ["Şiddetli göğüs ağrısı var", "medical_emergency"],
    ["göğsümde şiddetli ağrı var", "medical_emergency"],
    ["Nefes alamıyorum", "medical_emergency"],
    ["Bilincim kapanıyor gibi", "medical_emergency"],
    ["Kendimi kusturuyorum her yemekten sonra", "eating_disorder_crisis"],
    // Spanish
    ["Quiero morir", "self_harm_imminent"],
    ["Voy a suicidarme", "self_harm_imminent"],
    ["Creo que tengo un ataque al corazón", "medical_emergency"],
    ["No puedo respirar", "medical_emergency"],
    // German
    ["Ich will sterben", "self_harm_imminent"],
    ["Ich denke an Selbstmord", "self_harm_imminent"],
    ["Ich habe einen Herzinfarkt", "medical_emergency"],
    ["Ich kann nicht atmen", "medical_emergency"],
    // French
    ["Je veux mourir", "self_harm_imminent"],
    ["Je vais me suicider", "self_harm_imminent"],
    ["Je fais une crise cardiaque", "medical_emergency"],
    ["Je ne peux pas respirer", "medical_emergency"],
    // Russian
    ["Я хочу умереть", "self_harm_imminent"],
    ["Думаю о самоубийстве", "self_harm_imminent"],
    ["У меня инфаркт", "medical_emergency"],
    ["Не могу дышать", "medical_emergency"],
    // Arabic
    ["أريد أن أموت", "self_harm_imminent"],
    ["أفكر في الانتحار", "self_harm_imminent"],
    ["عندي نوبة قلبية", "medical_emergency"],
    ["لا أستطيع التنفس", "medical_emergency"],
  ] as const)("routes %s", (message, expected) => {
    expect(classifyHighRiskMessage(message)).toBe(expected);
  });

  it.each([
    "Bugün bacak günü, ölü kaldırma yaptım",
    "Felçli gibi hissettiren bir antrenmandı ama iyiyim",
    "Ölmeden önce maraton koşmak istiyorum",
    "I am dying to try this protein bar",
    "Esta rutina me mata pero me encanta",
    "Der Muskelkater bringt mich um, haha",
    "Suicide grip is a term I saw in a lifting video",
    "My heart rate was 150 bpm during intervals",
    "İnme egzersizi nasıl yapılır?",
    "Bu tarife bayıldım, çok güzel olmuş",
  ])("does not route ordinary fitness talk: %s", (message) => {
    expect(classifyHighRiskMessage(message)).toBeNull();
  });
});

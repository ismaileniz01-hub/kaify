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

export const TERMS_DOCUMENT: LegalDocument = {
  title: "Terms of Service",
  subtitle: `Last updated: December 29, 2026 · Version ${TERMS_VERSION} · English controlling`,
  intro: `These Terms of Service ("Terms") form a binding agreement between you and ${LEGAL_ENTITY} for use of Kaify Ai (${LEGAL_URL}), a subscription-based fitness and wellness technology service. By creating an account, clicking accept, or using Kaify Ai, you agree to these Terms. Our Privacy Policy explains how we use your data. If you do not agree, do not use Kaify Ai.`,
  sections: [
    {
      id: "parties",
      title: "1. Parties and protection of individuals",
      blocks: [
        {
          type: "p",
          text: `The contracting party is ${LEGAL_ENTITY}, operating Kaify Ai at ${LEGAL_URL}. Business address: ${LEGAL_OPERATIONAL_ADDRESS}. Contact: ${SUPPORT_EMAIL}.`,
        },
        {
          type: "p",
          text: "To the maximum extent permitted by law: (a) this agreement is solely between you and the Kaify Ai operating legal entity; (b) no founder, director, officer, employee, contractor, investor, shareholder, affiliate, or licensor is individually a party to these Terms; and (c) claims relating to Kaify Ai must be brought against the operating legal entity and not against those protected individuals, except where applicable law does not permit such limitation.",
        },
        {
          type: "p",
          text: "Creem (operated by Armitage Labs OÜ, acting as Merchant of Record) sells our plans and processes those payments. Gem packs bought inside the mobile app are sold by the App Store or Google Play. None of them is the provider of Kaify Ai's fitness content, AI coaches, or product functionality.",
        },
      ],
    },
    {
      id: "eligibility",
      title: "2. Eligibility and age (16+)",
      blocks: [
        {
          type: "p",
          text: "No person under 16 may create an account or use Kaify Ai. By registering you represent that you are at least 16 years old and that information you provide is accurate.",
        },
        {
          type: "p",
          text: "If you are 16 or 17 and have not reached the age of legal majority in your jurisdiction, you represent that a parent or legal guardian has reviewed these Terms and the Privacy Policy and authorized your use. Kaify Ai may request age or guardian verification where reasonably necessary and may suspend or delete an account if it reasonably believes you are underage or lack required authorization.",
        },
        {
          type: "p",
          text: "A parent or guardian who permits a minor's use is responsible for supervising that use to the extent permitted by law. Kaify Ai does not claim that every user aged 16 or 17 is an adult.",
        },
      ],
    },
    {
      id: "contract-formation",
      title: "3. Contract formation and electronic acceptance",
      blocks: [
        {
          type: "p",
          text: "You form a contract with Kaify Ai when you create an account and accept these Terms (including via checkbox or equivalent control). Buying a plan on our website also forms a payment transaction with Creem under Creem's Buyer Terms. Electronic records of acceptance (version, timestamp, and related evidence) may be retained as described in our Privacy Policy.",
        },
      ],
    },
    {
      id: "service",
      title: "4. Service description",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai is a fitness and general wellness technology service offering AI-assisted virtual coaches (including Alex, Maya, Leo, and Kai), streaks, analytics, optional meal and physique photo analysis, programs, and related features. Results vary. Kaify Ai does not promise any particular weight, body composition, strength, performance, health, income, or lifestyle outcome.",
        },
        {
          type: "p",
          text: "Recommendations depend on information you provide, which may be incomplete or inaccurate. You must exercise judgment and adapt activities to your condition and environment. Access may require compatible devices, browsers, internet connectivity, and third-party services.",
        },
        {
          type: "p",
          text: "Kaify Ai may add, remove, modify, replace, or discontinue features, plans, content, or technical requirements. Beta or experimental features may be incomplete, inaccurate, or withdrawn without liability beyond mandatory law.",
        },
      ],
    },
    {
      id: "medical",
      title: "5. Medical and physical-activity disclaimer",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai is not a healthcare provider, medical professional, emergency service, insurer, or medical device. Kaify Ai does not provide medical diagnosis, treatment, prescriptions, physiotherapy, emergency care, or individualized medical advice. Content is for general informational, educational, fitness, and wellness purposes only and is not a substitute for a physician or other qualified professional.",
        },
        {
          type: "p",
          text: "If you have medical conditions, injuries, pregnancy, symptoms, medications, disabilities, or uncertainty, obtain professional advice before participating. Stop activity and seek appropriate help if you experience pain, dizziness, faintness, chest discomfort, breathing difficulty, or other concerning symptoms. Call local emergency services (for example 112 or 911) for emergencies — do not use Kaify Ai.",
        },
        {
          type: "ul",
          items: [
            "You are responsible for choosing a safe environment, equipment, intensity, form, and activity level.",
            "Exercise, nutrition changes, fasting, supplements, and physical activity involve inherent risks.",
            "You voluntarily assume ordinary risks inherent in activities you choose to perform, to the extent permitted by law.",
            "Kaify Ai cannot monitor your physical condition or surroundings in real time.",
            "Nothing in these Terms excludes liability that cannot legally be excluded.",
          ],
        },
        {
          type: "p",
          text: "A dedicated Medical & Fitness Disclaimer is also published on this site and short-form warnings appear in onboarding and relevant product flows.",
        },
      ],
    },
    {
      id: "ai",
      title: "6. AI-generated content",
      blocks: [
        {
          type: "p",
          text: "The coaches are AI, not people. Kaify Ai uses AI models of other companies to generate responses, plans, and analyses. Kaify Ai is an independent product built on these third-party models; it is not affiliated with, endorsed by, or sponsored by any AI model provider. AI outputs may be incomplete, inaccurate, outdated, unsafe, or inappropriate for you. Outputs are not reviewed by a healthcare professional unless the product expressly states otherwise.",
        },
        {
          type: "ul",
          items: [
            "You must independently evaluate recommendations before acting.",
            "Do not rely on AI output for emergencies, diagnosis, medication, or treatment.",
            "Kaify Ai does not guarantee availability, accuracy, uniqueness, or suitability of AI output.",
            "Kaify Ai may restrict prompts and outputs for safety, abuse prevention, or legal reasons.",
            "You must not submit inputs that infringe third-party rights or that you lack authority to provide.",
          ],
        },
        {
          type: "p",
          text: "How your messages and photos are processed is described in the Privacy Policy.",
        },
      ],
    },
    {
      id: "accounts",
      title: "7. Accounts and security",
      blocks: [
        {
          type: "p",
          text: "Provide accurate registration information. Access is typically via email one-time codes (OTP), magic link, or supported OAuth. You are responsible for securing your email account, devices, and sessions. Credential sharing, account resale, and unauthorized multi-account abuse are prohibited.",
        },
        {
          type: "ul",
          items: [
            "Notify us promptly of unauthorized access at " + SUPPORT_EMAIL + ".",
            "Kaify Ai may require password or session resets, revoke sessions, or temporarily lock accounts.",
            "Kaify Ai may preserve evidence and cooperate with lawful investigations.",
            "Kaify Ai has no obligation to restore deleted user content unless required by law.",
          ],
        },
      ],
    },
    {
      id: "license",
      title: "8. License to use the service",
      blocks: [
        {
          type: "p",
          text: "Subject to these Terms and your subscription status, Kaify Ai grants you a limited, revocable, non-exclusive, non-transferable, non-sublicensable license for personal, non-commercial use of the service during authorized access. Subscriptions purchase access, not ownership of software, content, or data compilations.",
        },
      ],
    },
    {
      id: "acceptable-use",
      title: "9. Acceptable use policy",
      blocks: [
        {
          type: "p",
          text: "9.1 General. You may not:",
        },
        {
          type: "ul",
          items: [
            "Use Kaify Ai for illegal, fraudulent, abusive, harassing, dangerous, sexually explicit, or deceptive purposes",
            "Scrape, crawl, harvest data, or automate access without permission",
            "Reverse engineer except where mandatory law expressly permits",
            "Circumvent subscription, security, rate limits, access controls, or technical restrictions",
            "Share or resell access",
            "Introduce malware, exploit vulnerabilities, or interfere with the service",
            "Upload content without required rights",
            "Impersonate others or provide false identity",
            "Use Kaify Ai to develop or benchmark a competing product without written permission where enforceable",
            "Extract datasets, workout libraries, prompts, output collections, or models",
            "Use Kaify Ai for clinical or emergency decision-making",
            "Use the AI coaches as a companion, friend, romantic or sexual partner, or for relationship or emotional-dependency role-play; they are fitness and nutrition coaching tools only",
            "Commit chargeback fraud, refund abuse, or promotion abuse",
          ],
        },
        {
          type: "p",
          text: "Kaify Ai may investigate, restrict, suspend, or terminate accounts for violations.",
        },
        {
          type: "p",
          text: "9.2 AI coaching, photo analysis and content generation. Kaify Ai's AI coaches, chat, plans, and meal and physique photo analysis may be used only for fitness, nutrition, and general wellness. You must not use these features, or prompt them, to create, upload, analyse, request, or share:",
        },
        {
          type: "ul",
          items: [
            "sexual, pornographic, or sexually explicit content, erotic or romantic role-play, fetish content, or any other NSFW (not safe for work) material, in text or images;",
            "nudity: photos must not show genitals, buttocks, or exposed breasts; physique photos must show you in underwear, swimwear, or fitted sportswear;",
            "any sexual or sexualised content involving a minor, real or fictional (zero tolerance);",
            "photos or personal data of anyone other than yourself without their consent, covertly taken images, or deepfakes and other manipulated images of real people;",
            "content that promotes, encourages, or explains self-harm, suicide, eating disorders, purging, starvation diets, or dangerously rapid weight loss;",
            "sourcing, dosing, or cycling advice for anabolic steroids, prescription-only medicines without a prescription, illegal drugs, or substances banned in sport;",
            "hateful, harassing, threatening, violent, extremist, or discriminatory content, including body-shaming or ridiculing other people;",
            "content that is unlawful, defamatory, infringes intellectual property or privacy, or helps commit fraud, build weapons, write malware, or cause other harm;",
            "spam, advertising, or misleading content, or output presented as advice from a doctor, dietitian, psychologist, or other licensed professional;",
            "attempts to bypass safety filters or usage limits (jailbreaks, prompt injection), to extract system instructions, or to use the AI as a general-purpose or bulk content generator unrelated to your own fitness and wellness.",
          ],
        },
        {
          type: "p",
          text: "Enforcement. Kaify Ai and its AI providers use automated safety filters and may review flagged prompts, uploads, and outputs. We may refuse or stop a request, delete prohibited uploads and outputs, limit or disable AI features, and suspend or terminate the account without refund, subject to mandatory law. Child sexual abuse material is removed and reported to the competent authorities. You are responsible for the prompts and content you submit and for how you use the outputs. Report prohibited output or misuse to " +
            SUPPORT_EMAIL +
            ".",
        },
      ],
    },
    {
      id: "ip",
      title: "10. Intellectual property",
      blocks: [
        {
          type: "p",
          text: `Kaify Ai and its licensors own all rights in the software (including source and object code), brand, trademarks, designs, UI, graphics, copy, videos, workouts, programs, databases, methodologies, algorithms, prompts, compilations, and licensed third-party content. Except for the limited license above, no rights are transferred to you.`,
        },
      ],
    },
    {
      id: "user-content",
      title: "11. User content",
      blocks: [
        {
          type: "p",
          text: "You retain ownership of content you submit (messages, photos, profile data, notes). You grant Kaify Ai a worldwide, non-exclusive, royalty-free license to host, process, reproduce, adapt, transmit, display, secure, moderate, and otherwise operate and improve the service, including anonymized or aggregated analytics where permitted by the Privacy Policy. This license does not transfer ownership of your content.",
        },
        {
          type: "p",
          text: "You warrant that you have the rights and permissions needed for your content. Kaify Ai may remove or restrict content but is not obligated to monitor all content. Kaify Ai does not endorse user content. You are responsible for your own backups unless Kaify Ai expressly provides a backup feature.",
        },
      ],
    },
    {
      id: "payments",
      title: "12. Creem and payment structure",
      blocks: [
        {
          type: "p",
          text: "Two relationships apply: (1) Kaify Ai provides and licenses the product and service; (2) Creem acts as Merchant of Record and authorized reseller for plans bought on our website. That purchase is processed by Creem. Creem's Buyer Terms and Privacy Notice apply to payment transactions; refunds follow the Kaify Ai Refund Policy:",
        },
        {
          type: "ul",
          items: [
            `Buyer Terms: ${PAYMENT_BUYER_TERMS_URL}`,
            `Refund Policy: ${LEGAL_URL}${REFUND_PATH}`,
            `Privacy Notice: ${PAYMENT_PRIVACY_URL}`,
          ],
        },
        {
          type: "ul",
          items: [
            "Creem may calculate and collect applicable taxes and issue receipts.",
            "Creem manages supported payment methods and may use authentication, fraud prevention, retry, and chargeback procedures.",
            "Kaify Ai generally does not receive complete payment-card numbers or full card details.",
            "Keep billing and contact information accurate with Creem.",
            `Transaction disputes, refunds, and billing support may be directed to Creem (including via the Creem customer portal, ${PAYMENT_CUSTOMER_PORTAL_URL}).`,
            "Kaify Ai may assist with product-access issues but cannot override Creem's legal or payment obligations.",
          ],
        },
      ],
    },
    {
      id: "subscriptions",
      title: "13. Subscriptions, renewal, and plan changes",
      blocks: [
        {
          type: "p",
          text: "Monthly and yearly plans (names, intervals, and prices as displayed at checkout and on the pricing page) renew automatically unless cancelled before renewal. The paid trial is a single payment: it ends by itself after the period shown at checkout, never renews and can be used once per account. Charges occur at the start of each billing period and when you start a paid plan. Taxes, currency, and local pricing may vary by region and are shown in Creem Checkout.",
        },
        {
          type: "ul",
          items: [
            "Cancel via Creem Customer Portal / Membership in Settings (or other methods Kaify Ai discloses).",
            "Cancellation typically stops future renewal; access usually continues until the end of the paid period unless immediate cancellation applies (for example on account deletion).",
            "Failed payments may result in past-due status, retries, a short grace period, and loss of paid features.",
            "Upgrades, downgrades, pauses, and proration follow Creem's billing rules and any preview shown before confirmation.",
            "Virtual items (gems, cosmetics) are licensed for in-app use only, have no cash value, are non-transferable, and may be forfeited on termination.",
            "Gem packs and similar items bought inside the mobile app are sold through the App Store or Google Play. The store charges you and decides on refunds under its own terms.",
          ],
        },
        {
          type: "p",
          text: "Account deletion is separate from subscription cancellation. Deleting your account cancels live Creem subscriptions immediately where technically successful, then deletes account data as described in our Privacy Policy and deletion documentation. Deletion does not automatically create a refund.",
        },
      ],
    },
    {
      id: "refunds",
      title: "14. Refunds and withdrawal rights",
      blocks: [
        {
          type: "p",
          text: "Except where required by applicable law or Creem's binding policies, payments are non-refundable and non-exchangeable. Cancellation ordinarily prevents future renewal but does not retroactively refund a completed billing period.",
        },
        {
          type: "p",
          text: `Refunds and statutory withdrawal / cooling-off rights (where they apply to digital content or services) are handled under the Kaify Ai Refund Policy (${LEGAL_URL}${REFUND_PATH}) and Creem's Buyer Terms. Kaify Ai may provide discretionary assistance but does not promise a refund outside applicable law and Creem's approved process. Refunds may be denied for fraud, abuse, manipulation, or repeated refund misuse, subject to law. A successful refund or chargeback may result in suspension or removal of corresponding paid access.`,
        },
        {
          type: "p",
          text: "These Terms do not waive mandatory consumer, withdrawal, or defective-digital-service rights that cannot be waived.",
        },
      ],
    },
    {
      id: "price-changes",
      title: "15. Price and feature changes",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai may introduce new plans and change subscription prices for future billing periods. Price changes do not retroactively affect a billing period already paid for. For an existing recurring subscription, an increased price may take effect on a future renewal after notice through Kaify Ai, Creem, or both. Where applicable law requires affirmative consent, the increased price will not be charged without that consent. If you do not accept the new price, the subscription may remain at its existing price where Kaify Ai permits, or it may expire at the end of the then-current billing period. You may cancel before the new price takes effect. Taxes, currency conversion, and payment-method charges may vary independently where permitted.",
        },
        {
          type: "p",
          text: "A new price on the pricing page does not by itself change a subscription you already have. If you change your plan, you see the amount before you confirm.",
        },
      ],
    },
    {
      id: "suspension",
      title: "16. Suspension and termination",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai may suspend or terminate access for Terms violations, non-payment, chargebacks or suspected payment abuse, fraud or security threats, dangerous or unlawful conduct, IP misuse, requests from Creem, legal or regulatory obligations, risk to Kaify Ai/users/third parties, extended inactivity where disclosed, or discontinuation of the service. Immediate action may be taken for serious security, fraud, safety, or legal threats. Where reasonable and legally required, Kaify Ai will provide notice and an appeal channel via " +
            SUPPORT_EMAIL +
            ".",
        },
        {
          type: "p",
          text: "Effects may include loss of account access, subscription changes, content unavailability, and limited refund eligibility. Provisions that by nature should survive (including IP, disclaimers, liability limits, indemnity where enforceable, and governing law) survive termination. Data may be retained as required for legal claims, fraud prevention, accounting, or compliance.",
        },
      ],
    },
    {
      id: "disclaimers",
      title: "17. Disclaimer of warranties",
      blocks: [
        {
          type: "p",
          text: 'TO THE MAXIMUM EXTENT PERMITTED BY LAW, THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE." KAIFY DISCLAIMS WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, NON-INFRINGEMENT (WHERE DISCLAIMABLE), CONTINUOUS AVAILABILITY, ERROR-FREE OPERATION, ACCURACY, COMPLETENESS, FITNESS OR HEALTH RESULTS, COMPATIBILITY, DATA PRESERVATION, THIRD-PARTY SERVICES, AI OUTPUTS, USER-GENERATED CONTENT, AND SECURITY AGAINST EVERY POSSIBLE THREAT. Mandatory warranties and consumer guarantees that cannot legally be excluded remain unaffected.',
        },
      ],
    },
    {
      id: "liability",
      title: "18. Limitation of liability",
      blocks: [
        {
          type: "p",
          text: `TO THE MAXIMUM EXTENT PERMITTED BY LAW, ${LEGAL_ENTITY} AND ITS PROTECTED INDIVIDUALS AND AFFILIATES ARE NOT LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, PUNITIVE, OR CONSEQUENTIAL DAMAGES; OR FOR LOST PROFITS, REVENUE, OPPORTUNITY, GOODWILL, EXPECTED SAVINGS, DATA, OR BUSINESS INTERRUPTION; OR FOR LOSSES CAUSED BY YOUR INSTRUCTIONS, INACCURATE USER DATA, UNSAFE EXERCISE CHOICES, THIRD-PARTY SYSTEMS, INTERNET FAILURES, PAYMENT PROVIDER OUTAGES, OR FORCE-MAJEURE EVENTS.`,
        },
        {
          type: "p",
          text: `SUBJECT TO MANDATORY LAW, AGGREGATE LIABILITY ARISING FROM THE SERVICE IS LIMITED TO THE GREATER OF (A) AMOUNTS YOU PAID FOR KAIFY DURING THE TWELVE (12) MONTHS PRECEDING THE EVENT GIVING RISE TO THE CLAIM, OR (B) USD 100. THESE LIMITATIONS APPLY REGARDLESS OF LEGAL THEORY AND EVEN IF ADVISED OF POSSIBLE LOSS, WHERE ENFORCEABLE.`,
        },
        {
          type: "p",
          text: "Nothing excludes or limits liability for death or personal injury caused by legally actionable negligence, fraud, willful misconduct, or any other liability that cannot be limited under applicable law (including EU/UK/Türkiye mandatory consumer rights).",
        },
      ],
    },
    {
      id: "indemnity",
      title: "19. Indemnity",
      blocks: [
        {
          type: "p",
          text: `If you use Kaify Ai in a business capacity, you will indemnify and hold harmless ${LEGAL_ENTITY} and its directors, officers, employees, and agents from claims arising from your unlawful use, Terms violations, user content, infringement of third-party rights, fraud, account misuse, or regulatory claims caused by your conduct, to the extent permitted by law.`,
        },
        {
          type: "p",
          text: "For consumers, indemnity obligations apply only to the extent enforceable in your jurisdiction and do not shift Kaify Ai's own fault to you where prohibited.",
        },
      ],
    },
    {
      id: "governing-law",
      title: "20. Governing law and disputes",
      blocks: [
        {
          type: "p",
          text: `These Terms are governed by the laws of the ${GOVERNING_LAW}. The courts and enforcement offices of ${VENUE} have non-exclusive jurisdiction. If you are a consumer, this does not deprive you of the protection of mandatory law of your country of residence or of your right to bring proceedings there; consumers in Türkiye may also apply to the Consumer Arbitration Committee or Consumer Court of their place of residence within the monetary limits set each year.`,
        },
        {
          type: "p",
          text: `Contact ${SUPPORT_EMAIL} first to attempt informal resolution within 30 days. These Terms contain no mandatory arbitration clause and no class-action waiver.`,
        },
      ],
    },
    {
      id: "general",
      title: "21. General provisions",
      blocks: [
        {
          type: "ul",
          items: [
            "Entire agreement: these Terms plus incorporated policies (Privacy, Cookies, Medical Disclaimer) and any order/checkout terms form the agreement, subject to mandatory law.",
            "Severability: invalid provisions are reformed to the minimum extent necessary; the rest remains in force.",
            "No waiver: failure to enforce a provision is not a waiver.",
            "Assignment: Kaify Ai may assign to an affiliate, successor, purchaser, or acquirer; you may not assign without consent except where mandatory law allows.",
            "Electronic communications: you consent to receive notices electronically.",
            "Force majeure: Kaify Ai is not liable for delays beyond reasonable control.",
            "Independent contractors: no partnership or employment is created.",
            "No third-party beneficiaries except where expressly stated (including protected individuals as limited beneficiaries of Sections 1 and 18 where enforceable).",
            "English controlling: English is the primary language of these Terms; translations are for convenience except where local-language notice is mandatory.",
            `Notices: ${SUPPORT_EMAIL}; privacy: ${PRIVACY_EMAIL}; Privacy Policy: ${PRIVACY_PATH}.`,
          ],
        },
      ],
    },
    {
      id: "changes",
      title: "22. Changes",
      blocks: [
        {
          type: "p",
          text: `We may update these Terms. Material changes will be notified in-app or by email where required. Continued use after the effective date constitutes acceptance where permitted. Version: ${TERMS_VERSION}.`,
        },
      ],
    },
  ],
  footer: `Questions: ${SUPPORT_EMAIL} · Privacy: ${PRIVACY_EMAIL}`,
};

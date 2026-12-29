import {
  LEGAL_ENTITY,
  LEGAL_OPERATIONAL_ADDRESS,
  LEGAL_URL,
  PAYMENT_PRIVACY_URL,
  PRIVACY_VERSION,
  SUPPORT_EMAIL,
} from "@/lib/legal/constants";
import type { LegalDocument } from "./types";

export const PRIVACY_DOCUMENT: LegalDocument = {
  title: "Privacy Policy",
  subtitle: `Last updated: December 29, 2026 · Version ${PRIVACY_VERSION}`,
  intro: `This Privacy Policy explains what personal data ${LEGAL_ENTITY} ("Kaify Ai", "we", "us") uses when you visit ${LEGAL_URL} or use the Kaify Ai app, why we use it, how long we keep it and what you can do about it. In short: we use your data to coach you and to run the service. We do not sell it and we do not show advertising.`,
  sections: [
    {
      id: "controller",
      title: "1. Who is responsible",
      blocks: [
        {
          type: "p",
          text: `The data controller is ${LEGAL_ENTITY}, ${LEGAL_OPERATIONAL_ADDRESS}. For every question or request about your data write to ${SUPPORT_EMAIL}.`,
        },
        {
          type: "p",
          text: "This Policy covers our website, our apps and the messages we send you. Other websites that we link to have their own policies.",
        },
      ],
    },
    {
      id: "categories",
      title: "2. Data we use",
      blocks: [
        {
          type: "ul",
          items: [
            "Account: email, name, language, time zone, country, sign-in identifiers, and a profile photo if you add one",
            "Age: your birth date, to make sure that you are at least 16 and to set safe limits",
            "Body and goals: height, weight, sex or gender if you give it, goal, experience, activity level and equipment",
            "Health and training: workouts, meals, water, steps, check-ins, allergies, injuries and conditions that you write down",
            "Conversations: your messages to the coaches, their answers, and the notes the coaches keep to remember you",
            "Photos: meal and body photos that you send for analysis, and the results",
            "Device and security: IP address, browser and device type, signed-in devices, security records and error reports",
            "Purchases: plan, status, order numbers and billing email. We never receive your full card number",
            "Support messages, and records of the consents you give or withdraw",
          ],
        },
        {
          type: "p",
          text: "Most of this comes from you or from using Kaify Ai. If you sign in with Apple or Google, we receive the email and the identifier they give us. The payment company tells us whether a purchase is active. We do not buy data about you.",
        },
        {
          type: "p",
          text: "Steps from Apple Health or Health Connect: only if you connect them, we read your step counts of the last 7 days. We use them to show your activity and to coach you, never for advertising, and we write nothing back. Our use of data received from Health Connect follows the Health Connect Permissions policy, including its Limited Use requirements.",
        },
        {
          type: "p",
          text: "Voice typing: if you use the microphone button in the chat, your browser or phone turns speech into text with its own service. We receive only the text.",
        },
        {
          type: "p",
          text: "An email, a name, a birth date and your basic body data are needed to create an account and to coach you. Without them we cannot provide the service. Everything marked optional can be left out.",
        },
      ],
    },
    {
      id: "purposes-bases",
      title: "3. Why we use it, and on what legal basis",
      blocks: [
        {
          type: "ul",
          items: [
            "To run your account, plans, coaching and purchases: our contract with you",
            "To process health data, conversations and photos with AI: your explicit consent",
            "To send push notifications, and to load optional cookies: your consent",
            "To keep the service secure, prevent abuse, fix errors and see which features are used: our legitimate interest in a safe, working service",
            "To keep payment records and answer authorities: legal obligation",
            "To handle claims and disputes: our legitimate interest in defending our rights",
          ],
        },
        {
          type: "p",
          text: "You can withdraw a consent at any time in Settings → Privacy and security. What was done before stays lawful; coaching chat and photo analysis stop until you agree again.",
        },
      ],
    },
    {
      id: "health",
      title: "4. Health data",
      blocks: [
        {
          type: "p",
          text: "Health and fitness data is sensitive, so we use it only to provide the coaching you ask for. We do not sell it, do not use it for advertising and do not give it to data brokers, insurers or employers. We do not train AI models of our own with it.",
        },
        {
          type: "p",
          text: "Kaify Ai is a wellness service, not a healthcare provider, and is not covered by HIPAA. Where a state consumer health data law such as the Washington My Health My Data Act applies to you, you have the rights that law gives you; write to us to use them.",
        },
      ],
    },
    {
      id: "ai",
      title: "5. AI coaching and photos",
      blocks: [
        {
          type: "p",
          text: "The coaches are AI, not people. To answer you, your message, any photo you send and the parts of your profile that matter for the answer are sent to the companies whose AI models we use: Anthropic and Google, in the United States. We do not add your name or email address. This happens only after you have agreed to it.",
        },
        {
          type: "p",
          text: "Meal and body photos are used for the analysis and are not saved on our servers afterwards; we keep the result.",
        },
        {
          type: "p",
          text: "Live form check: if it is available and you start it, the camera picture is analysed on your own device. The video is not recorded, not stored and not sent to us or to anyone else. When you finish a guided workout, only its figures are saved: exercises, sets, repetitions, weight and which corrections were needed.",
        },
        {
          type: "p",
          text: "The coaches' suggestions are automated and can be wrong. They are not medical advice, and we make no decision about you by automated means that has legal or similarly significant effects.",
        },
      ],
    },
    {
      id: "sharing",
      title: "6. When data leaves Kaify Ai",
      blocks: [
        {
          type: "p",
          text: "We share data only as far as the service needs it, and only with:",
        },
        {
          type: "ul",
          items: [
            "Hosting, database and file storage companies that run the service for us. The database is in the European Union (Germany)",
            "The AI companies described in section 5, for messages and photos (United States)",
            "Security and reliability companies for bot protection, abuse limits and error reports: IP address, browser data and technical records (European Union and United States)",
            "The notification service of your phone or browser maker, if you turn notifications on: a device token and the notification text",
            "Email companies: your email address, to deliver sign-in codes and, only if you signed up for it, our newsletter",
            `Creem, the seller and payment company for our plans. It is itself responsible for the payment data it collects (${PAYMENT_PRIVACY_URL}). Purchases inside the app are handled by the App Store or Google Play and a company that verifies them for us. Purchases before December 2026 were handled by an earlier payment company`,
            "Authorities and courts, when the law requires it, and a successor if the business is ever transferred, under the same protections",
          ],
        },
        {
          type: "p",
          text: "Companies that work for us may use the data only to provide their service to us and must protect it at least as well as this Policy describes. The country ranking shows country totals only, never your name or anything about you.",
        },
        {
          type: "p",
          text: "Some of these companies are outside your country, mainly in the United States. Where the law requires it, transfers rest on an adequacy decision, standard contractual clauses or another permitted basis. Until December 2026, coaching chat text was also processed by an AI company in the People's Republic of China; this has ended.",
        },
      ],
    },
    {
      id: "cookies",
      title: "7. Cookies",
      blocks: [
        {
          type: "p",
          text: "Necessary cookies keep you signed in and secure. Everything else loads only if you accept it. Details and your choices are in the Cookie Policy.",
        },
      ],
    },
    {
      id: "retention",
      title: "8. How long we keep data",
      blocks: [
        {
          type: "ul",
          items: [
            "Account and profile: until you delete your account",
            "Chats and coach notes: 24 months from the day they were written. We warn you before old chats are removed",
            "Workouts, meals, steps and other health figures: up to 36 months",
            "Notifications: 12 months",
            "Consent records: until you delete your account",
            "Payment events: up to 7 years for tax and accounting. When you delete your account they are no longer linked to you",
          ],
        },
        {
          type: "p",
          text: "Copies in backups and in providers' logs disappear a little later, when those are overwritten.",
        },
      ],
    },
    {
      id: "security",
      title: "9. Security",
      blocks: [
        {
          type: "p",
          text: "Data travels over encrypted connections, each member can reach only their own records, and our own access is limited and admin actions are logged. You can turn on two-step sign-in and see your signed-in devices in Settings. No system is perfectly secure; if a breach puts you at risk, we will tell you and the authorities as the law requires.",
        },
      ],
    },
    {
      id: "rights",
      title: "10. Your rights",
      blocks: [
        {
          type: "p",
          text: "Everyone can do this directly in Settings → Privacy and security: download their data, withdraw AI consent and delete the account. Your profile can be corrected at any time.",
        },
        {
          type: "p",
          text: "Depending on where you live, you can also ask for access to your data and to know who has received it, have it corrected or erased, restrict or object to its use, receive it in a portable form, and not be treated worse for using these rights. US residents may also opt out of the sale or sharing of data; we do neither.",
        },
        {
          type: "p",
          text: `Write to ${SUPPORT_EMAIL}. We may check that the request comes from you, and we answer within 30 days. If you are not satisfied, you can appeal to us or complain to your data protection authority.`,
        },
      ],
    },
    {
      id: "minors",
      title: "11. Members aged 16 and 17",
      blocks: [
        {
          type: "p",
          text: "Kaify Ai is for people aged 16 and over. For members under 18 we apply stricter coaching limits. We delete accounts that turn out to belong to someone under 16; if you know of one, please tell us.",
        },
      ],
    },
    {
      id: "deletion",
      title: "12. Deleting your account",
      blocks: [
        {
          type: "p",
          text: `Delete your account in Settings → Privacy and security, or ask for it at ${LEGAL_URL}/delete-account if you no longer have the app. A running plan bought on our website is cancelled first, then your data is deleted. Cancelling a plan alone keeps your account. Deletion does not by itself create a refund. If you cannot sign in, write to ${SUPPORT_EMAIL} from the address on the account.`,
        },
      ],
    },
    {
      id: "regional",
      title: "13. Regional information",
      blocks: [
        {
          type: "p",
          text: "European Economic Area, United Kingdom and Switzerland: the legal bases are those in section 3; health data is processed with explicit consent under Article 9(2)(a) GDPR. Türkiye: the notice under Law No. 6698 is at /kvkk. In other countries you have the rights that your local law grants.",
        },
      ],
    },
    {
      id: "changes",
      title: "14. Changes",
      blocks: [
        {
          type: "p",
          text: `When we change something important, we tell you in the app or by email before it applies and, where needed, ask for your consent again. The English text is the primary version unless your local law says otherwise. Version: ${PRIVACY_VERSION}.`,
        },
      ],
    },
  ],
  footer: `Contact: ${SUPPORT_EMAIL}`,
};

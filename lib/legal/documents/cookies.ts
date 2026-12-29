import {
  COOKIES_VERSION,
  LEGAL_URL,
  PRIVACY_PATH,
} from "@/lib/legal/constants";
import type { LegalDocument } from "./types";

export const COOKIES_DOCUMENT: LegalDocument = {
  title: "Cookie Policy",
  subtitle: `Last updated: December 29, 2026 · Version ${COOKIES_VERSION}`,
  intro: `This Cookie Policy explains which cookies and similar storage Kaify Ai (${LEGAL_URL}) uses in your browser, and how you control them.`,
  sections: [
    {
      id: "overview",
      title: "1. Overview and consent",
      blocks: [
        {
          type: "p",
          text: "Necessary cookies are always on, because the service does not work without them. Everything optional loads only after you accept it. You can change your mind at any time with the Cookie preferences button on this page or in the footer. If your browser sends the Global Privacy Control signal, optional cookies stay off.",
        },
      ],
    },
    {
      id: "essential",
      title: "2. Strictly necessary",
      blocks: [
        {
          type: "ul",
          items: [
            "Sign-in cookies: keep you signed in, for up to 30 days",
            "kaify_csrf: protects important actions against forged requests",
            "kaify_stepup: remembers for 10 minutes that you confirmed your second sign-in step",
            "kaify-lang: your language, for 1 year",
            "kaify_cookie_consent: your cookie choice with its date and version (local storage)",
            "kaify_legal_pending: remembers during sign-up that you accepted the Terms (local storage)",
            "Bot protection on sign-in and sign-up: a check by an outside company, whose badge is shown on those screens. It may set its own cookies",
            "Creem Checkout: opens and secures a payment that you start; Creem sets its own cookies there",
          ],
        },
      ],
    },
    {
      id: "functional",
      title: "3. Your settings on this device",
      blocks: [
        {
          type: "p",
          text: "We keep small preferences in your browser so that you do not have to choose again: unit (kaify-unit), sounds, streak animations already seen, a referral code you came with, messages waiting to be sent while you are offline. They stay on your device and are not used for advertising.",
        },
      ],
    },
    {
      id: "analytics",
      title: "4. Optional: analytics and marketing",
      blocks: [
        {
          type: "p",
          text: "Only if you accept optional cookies, our website loads usage measurement and a script of the outside company that sends our newsletter. That script may set cookies and recognise your visit. The mobile app never loads them.",
        },
      ],
    },
    {
      id: "errors",
      title: "5. Error reports",
      blocks: [
        {
          type: "p",
          text: "When something breaks, a technical report is sent to the company that monitors errors for us, so that we can repair it. It sets no advertising cookies, and we remove personal details from the reports.",
        },
      ],
    },
    {
      id: "manage",
      title: "6. Managing cookies",
      blocks: [
        {
          type: "p",
          text: `Use the Cookie preferences button, or delete the site data in your browser; you are then signed out and asked again. More about your data: ${PRIVACY_PATH}. Version: ${COOKIES_VERSION}.`,
        },
      ],
    },
  ],
};

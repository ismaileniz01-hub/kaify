# Kaify Ai Subprocessors (Compliance Faz 1)

Last updated: 2026-12-29

> **Internal.** The public texts name groups of recipients only, plus the AI companies and Creem. Give a member the names from this list when they ask who received their data (GDPR Art. 15, KVKK Art. 11).

| Processor | Purpose | Location | Data processed |
|-----------|---------|----------|----------------|
| **Supabase** | Database, auth, storage | EU (Frankfurt) | Account, health, chat, analytics |
| **Railway** | Hosting (Next.js server) | Service region | HTTP logs, deployment |
| **Anthropic (Claude API)** | AI coaching chat and photo analysis | US | Prompts, images (transient) |
| **Google (Gemini)** | Backup for AI chat and photo analysis | US | Prompts, images (transient) |
| **DeepSeek** (until 2026-12) | Past AI chat text; no longer used | CN/US API | Prompts |
| **Sentry** | Error monitoring | EU/US | Stack traces, scrubbed context |
| **Creem** | Payments (MoR) | Vendor regions | Billing email, subscription status |
| **Paddle** (until 2026-12) | Past payments (MoR); no longer used | US / UK | Billing email and subscription status of earlier purchases |
| **Google reCAPTCHA** | Bot protection | US | IP, interaction signals |
| **Sender.net** | Email marketing (waitlist) | US | Email, preferences |
| **Upstash** | Redis rate limiting / caching | Vendor regions | IP / rate-limit keys, short-lived cache |
| **Firebase (FCM) / Web Push** | Push notification delivery (when enabled) | US / global | Device push tokens, delivery metadata |
| **Apple Push Notification service** | Push delivery on iPhone | US / global | Device push tokens, notification text |
| **RevenueCat** | Verifies in-app purchases (when enabled) | US | App user id, purchase receipts |

### Termly (optional — not canonical)

**Termly** may be enabled via environment configuration (`NEXT_PUBLIC_TERMLY_PRIVACY_DATA_ID`) as an optional embed on legal pages. It is **not** the canonical Privacy Policy. The in-repo Privacy Policy at `/privacy` (and `lib/legal/documents/privacy.ts`) is authoritative. Prefer disabling Termly unless counsel explicitly requires the embed.

A new kind of recipient must be added to section 6 of the Privacy Policy. Data Processing Agreements should be signed in vendor dashboards where available.

**Change process:** [subprocessor-change-process.md](./subprocessor-change-process.md)  
**DPA signing tracker:** [transfer-signing-checklist.md](./transfer-signing-checklist.md)

Contact: privacy@kaifyai.org

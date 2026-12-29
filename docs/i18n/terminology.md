# i18n terminology lock (EN ↔ TR)

Canonical product terms. Do not invent synonyms in UI copy.

| Concept | EN | TR (allowed) | TR (banned) |
|---|---|---|---|
| Shop / store surface | Market | Market | Pazar, Mağaza (nav titles) |
| Daily streak action | Check-in | Seri kontrolü / kontrol et | Giriş, Giriş yap |
| Auth sign-in | Log in / Sign in | Giriş yap | (ok for auth only) |
| Auth sign-up CTA | Sign Up | Kaydol / Üye ol | Sign Up (TR UI) |
| Retry action | Retry | Tekrar dene | Retry (TR UI) |
| Continue action | Continue | Devam et | Continue (TR UI) |
| Dismiss | Dismiss | Kapat | Dismiss (TR UI) |
| Close | Close | Kapat | Close (TR UI) |

## Enforcement

- `tests/compliance/i18n-quality.test.ts` asserts Market labels, check-in ≠ Giriş, and canonical Retry/Continue TR forms.
- New TR strings that collide with auth "Giriş" for check-in keys fail CI.
- Prefer `t()` keys over hardcoded UI; prefer `lib/i18n/format.ts` for numbers/dates.
- Auth OTP email apply: `supabase/email-templates/RUNBOOK.md`.

## All other languages

- English is the source. The app, the public site and the help pages share one file per
  language in `lib/lang/`. All files have the same keys; a text that is missing or
  unusable shows in English, never as a key.
- Every language has at least 95 % of the texts (`LOCALE_MIN_TRANSLATED_RATIO`); the rest
  are words that are the same in both languages. `i18n-quality.test.ts` fails when one
  falls below that. The admin panel is not counted.
- The sentences the server writes itself (chat errors, safety answers, meal cards) are in
  `lib/i18n/copy/server.json`, the login mails in `supabase/email-templates/texts.json`,
  the written exercise guides in `lib/form-coach/text/`.
- **Stay in English everywhere:** exercise names, Push / Pull / Deload, plan names,
  the coaches' names, Freezie, Thunder, and the word DELETE that a member types to
  delete the account.
- Texts address the reader informally where the language has such a form.
- Sources: the texts were written by an AI model (Claude), language by language. No
  native speaker has checked them, so a correction from one always wins. The smaller
  languages (Yoruba, Maltese, Luxembourgish, Icelandic) need such a check the most.
- Legal documents exist only in English and Turkish on purpose.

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

- English is the source. The texts live in three packs: the app (`lib/lang/`), the
  public site (`lib/lang/site/`) and the help pages (`lib/lang/help/`). The app files
  all have the same keys; a text that is missing or unusable shows in English, never
  as a key.
- The goal is 95 % of the texts in each language (`LOCALE_MIN_TRANSLATED_RATIO`).
  Today only English and Turkish are there. The other languages can be chosen in the
  list, but only the ones in `REVIEWED_LOCALES` open by themselves, and those need at
  least 60 % (`REVIEWED_LOCALE_MIN_TRANSLATED_RATIO`). `i18n-quality.test.ts` checks
  both, and fails when a language reaches 95 % but does not open by itself yet.
- The public site and the help pages are written in English and Turkish. The other
  languages show them in English, so nobody reads a page in two languages.
- **Stay in English everywhere:** exercise names, Push / Pull / Deload, plan names,
  the coaches' names, Freezie, Thunder, and the word DELETE that a member types to
  delete the account.
- Texts address the reader informally where the language has such a form.
- Sources: product words come from a hand-written glossary, the sentences from a
  machine translation model that runs locally. No native speaker has checked them,
  so a correction from one always wins.
- Legal documents exist only in English and Turkish on purpose.

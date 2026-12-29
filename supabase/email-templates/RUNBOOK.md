# Auth OTP email templates — RUNBOOK

Templates live under `supabase/email-templates/`:

- `confirm-signup-otp.en.html` + `.subject.txt`
- `magic-link-otp.en.html` + `.subject.txt`
- `email-change-otp.en.html` + `.subject.txt`

All of them speak the 54 app languages. **Do not edit the html or subject files**: change
`texts.json`, then run `node scripts/build-auth-email-templates.mjs`. It writes the three
mails, their subjects and the subjects in `supabase/config.toml`; a test fails when they
do not match. The mails branch on the language of the request, English is the fallback:

```
{{ if eq (printf "%v" .Data.language) "tr" }}…Turkish…{{ else if eq (printf "%v" .Data.language) "de" }}…German…{{ else }}…English…{{ end }}
```

The subjects are about 4,000 characters long because of that. Supabase does not document a
limit; if it refuses them, `npm run auth:otp-template` prints the error and changes nothing.

## Apply to hosted Supabase

1. Ensure OTP length is **6** in Auth → Providers / Email settings.
2. Set `SUPABASE_ACCESS_TOKEN` (and project ref env vars expected by the script).
3. From repo root:

```bash
npm run auth:otp-template
```

4. Smoke: request OTP with `kaify-lang=tr` (or locale on the send-otp request) and confirm the email is Turkish; try one more language, and English.

## Manual Dashboard path (fallback)

Auth → Email Templates → paste HTML/subject from the files above for Confirm signup, Magic Link and Change Email Address. Keep `{{ .Token }}` and the `Data.language` branch intact.

## Notes

- Security and availability prerequisite: new addresses receive **Confirm signup**. Apply all three templates (`npm run auth:otp-template`) before deploying `send-otp-server.ts`, then run `node scripts/ops/preflight-auth-config.mjs`.
- App send path sets `data.language` from the request locale (`send-otp-server.ts`).
- Re-run the apply script after template edits; Dashboard and CLI can overwrite each other.

# scripts

Most scripts here run through `package.json` (`npm run ...`) or a workflow in
`.github/workflows`. These are run by hand:

| Script | Purpose |
|---|---|
| `optimize-pngs.mjs` | Recompress large PNGs in `public/` with sharp. `tests/performance` fails if an image the app uses is over 150 KB. |
| `build-auth-email-templates.mjs` | Write the login mails and their subjects from `supabase/email-templates/texts.json`. Run it after changing a text; `--check` fails if the mails are stale. |
| `motivation-quotes-import.mjs` | Import translated quotes dropped into `lib/motivation-quotes/incoming/`. |

Subfolders: `load-test/` (k6), `native/` (store and signing helpers), `ops/`
(operations runbook helpers), `security/` (CI scanners), `kaios-registry/`
(builds the KAIOS requirement report).

One-off image and migration scripts were removed in K-111; git history has them.

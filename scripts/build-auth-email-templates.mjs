#!/usr/bin/env node
/**
 * Writes the three login mails (html + subject) and the subjects in
 * supabase/config.toml from supabase/email-templates/texts.json.
 *
 *   node scripts/build-auth-email-templates.mjs          write the files
 *   node scripts/build-auth-email-templates.mjs --check  fail if they are stale
 */
import fs from "node:fs";
import path from "node:path";

const DIR = path.join(process.cwd(), "supabase", "email-templates");
const CONFIG = path.join(process.cwd(), "supabase", "config.toml");
const check = process.argv.includes("--check");
const texts = JSON.parse(fs.readFileSync(path.join(DIR, "texts.json"), "utf8"));

const MAILS = [
  {
    file: "confirm-signup-otp.en",
    config: "confirmation",
    dashboard: "Confirm signup",
    title: "confirm_title",
    body: "confirm_body",
    ignore: "ignore",
    note: "Every new (unconfirmed) address receives this one.",
  },
  {
    file: "magic-link-otp.en",
    config: "magic_link",
    dashboard: "Magic Link",
    title: "login_title",
    body: "login_body",
    ignore: "ignore",
    note: "Email OTP length must be 6 (Authentication → Providers → Email).",
  },
  {
    file: "email-change-otp.en",
    config: "email_change",
    dashboard: "Change Email Address",
    title: "change_title",
    body: "change_body",
    ignore: "ignore_change",
    note: "A link here would attach this address to someone else's account.",
  },
];

/** Turkish first, English last: any unknown or planted language value gets English. */
function byLanguage(key) {
  const codes = ["tr", ...Object.keys(texts).filter((code) => code !== "tr" && code !== "en")];
  const branches = codes.map(
    (code, i) => `{{ ${i ? "else if" : "if"} eq (printf "%v" .Data.language) "${code}" }}${texts[code][key]}`,
  );
  return `${branches.join("")}{{ else }}${texts.en[key]}{{ end }}`;
}

function html(mail) {
  const text = "font-family:system-ui,sans-serif";
  return `<!--
  Built by scripts/build-auth-email-templates.mjs from texts.json: edit that file.
  Supabase Dashboard → Authentication → Email Templates → ${mail.dashboard}
  ${mail.note}
  SECURITY: code only, never a link. A link would let one click confirm an
  account that somebody else registered.
-->
<h2 dir="auto" style="margin:0 0 16px;${text};color:#111;">${byLanguage(mail.title)}</h2>
<p dir="auto" style="margin:0 0 20px;${text};color:#444;line-height:1.5;">${byLanguage(mail.body)}</p>
<p style="margin:0 0 24px;font-family:ui-monospace,monospace;font-size:32px;font-weight:700;letter-spacing:0.35em;color:#7c3aed;">
  {{ .Token }}
</p>
<p dir="auto" style="margin:0;${text};font-size:13px;color:#888;line-height:1.5;">${byLanguage(mail.ignore)}</p>
`;
}

const stale = [];
function put(file, content) {
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "";
  if (current === content) return;
  if (check) stale.push(path.relative(process.cwd(), file));
  else fs.writeFileSync(file, content);
}

let config = fs.readFileSync(CONFIG, "utf8").replace(/\r\n/g, "\n");
for (const mail of MAILS) {
  const subject = `Kaify Ai: ${byLanguage(mail.title)}`;
  put(path.join(DIR, `${mail.file}.html`), html(mail));
  put(path.join(DIR, `${mail.file}.subject.txt`), `${subject}\n`);
  config = config.replace(
    new RegExp(`(\\[auth\\.email\\.template\\.${mail.config}\\]\\nsubject = )'[^'\\n]*'`),
    (_, head) => `${head}'${subject}'`,
  );
}
put(CONFIG, config);

if (stale.length) {
  console.error(`Stale login mails, run node scripts/build-auth-email-templates.mjs:\n${stale.join("\n")}`);
  process.exit(1);
}

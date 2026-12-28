/**
 * K-113: API errors and the native shell were hard-coded in Turkish, so an
 * English user saw "Bağlantı hatası…" on the iOS login screen and Turkish
 * messages in every API error. Server messages are now English developer
 * text (the web UI translates by `code`); the native shell and the handoff
 * page pick English or Turkish copy from the device language.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NATIVE_ENTRY_BOOT_SCRIPT,
  NATIVE_ENTRY_COPY_ID,
  nativeSessionHandoffHtml,
} from "@/lib/native/native-entry-boot";
import { SUPPORTED_LOCALES } from "@/lib/i18n/dictionary";
import { NATIVE_ENTRY_COPY_JSON } from "@/lib/native/native-entry-copy-all";
import {
  nativeAuthErrorMessage,
  nativeLoginCopy,
} from "@/native-app/src/login/native-login-copy";

const TURKISH_LETTERS = /[ğüşıöçĞÜŞİÖÇ]/;
const TURKISH_WORDS =
  /\b(Geçersiz|Gecersiz|alınamadı|alinamadi|kaydedilemedi|silinemedi|bulunamadı|yüklenemedi|uygulanamadı|gerekli|zorunludur|Lütfen|Lutfen|başarısız)\b/;

function tracked(...dirs: string[]): string[] {
  return execFileSync("git", ["ls-files", ...dirs], { encoding: "utf8" })
    .split("\n")
    .filter((file) => /\.(ts|tsx)$/.test(file));
}

describe("server API errors are not hard-coded Turkish (K-113)", () => {
  it("every ApiError message literal in app/ and lib/ is English", () => {
    const offenders: string[] = [];
    const call = /new (?:ApiError|ApiClientError)\(\s*"[A-Z_]+",\s*(?:[^;]*?\?\s*)?(?:"([^"]+)"|'([^']+)'|`([^`]+)`)(?:\s*:\s*"([^"]+)")?/g;
    for (const file of tracked("app", "lib")) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(call)) {
        for (const message of [match[1], match[2], match[3], match[4]]) {
          if (message && (TURKISH_LETTERS.test(message) || TURKISH_WORDS.test(message))) {
            offenders.push(`${file}: ${message}`);
          }
        }
      }
      for (const match of source.matchAll(/mapRpcError\([^,]+,\s*"[^"]*",\s*"([^"]+)"/g)) {
        if (TURKISH_LETTERS.test(match[1]!)) offenders.push(`${file}: ${match[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("native shell copy follows the device language (K-113)", () => {
  it("has no Turkish literals outside the copy table", () => {
    const offenders = tracked("native-app/src")
      .filter((file) => !file.endsWith("login/native-login-copy.ts"))
      .flatMap((file) =>
        readFileSync(file, "utf8")
          .split("\n")
          .filter((line) => !line.trim().startsWith("//") && !line.trim().startsWith("*"))
          .filter((line) => /["'`][^"'`]*[ğüşıöçĞÜŞİÖÇ][^"'`]*["'`]/.test(line))
          .map((line) => `${file}: ${line.trim()}`),
      );
    expect(offenders).toEqual([]);
  });

  it("shows every sentence of the sign-in screen in every language, else in English", () => {
    const shape = (value: unknown): unknown =>
      value && typeof value === "object"
        ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]).sort())
        : typeof value === "string" && value.trim() !== "";
    const want = shape(nativeLoginCopy("en"));
    for (const code of SUPPORTED_LOCALES) {
      expect(shape(nativeLoginCopy(code)), code).toEqual(want);
    }
  });

  it("maps API error codes to the right language and purpose", () => {
    const en = nativeLoginCopy("en");
    const tr = nativeLoginCopy("tr");
    expect(nativeAuthErrorMessage("NETWORK_ERROR", "send", en)).toBe(en.networkError);
    expect(nativeAuthErrorMessage("NETWORK_ERROR", "send", tr)).toBe("Bağlantı hatası. İnternetini kontrol edip tekrar dene.");
    expect(nativeAuthErrorMessage("OTP_RESEND_COOLDOWN", "send", en)).toBe(en.resendCooldown);
    expect(nativeAuthErrorMessage("UNAUTHORIZED", "verify", en)).toBe(en.invalidCode);
    expect(nativeAuthErrorMessage("UNAUTHORIZED", "password", tr)).toBe(tr.invalidCredentials);
    expect(nativeAuthErrorMessage("INTERNAL_ERROR", "verify", en)).toBe(en.verifyFailed);
    expect(nativeAuthErrorMessage(undefined, "send", tr)).toBe(tr.sendFailed);
  });
});

describe("native handoff page language (K-113)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("has all words of the handoff page in each language it ships", () => {
    const all = JSON.parse(NATIVE_ENTRY_COPY_JSON) as Record<string, Record<string, string>>;
    expect(Object.keys(all)).toEqual(expect.arrayContaining(["en", "tr"]));
    expect(Object.keys(all).filter((code) => !(SUPPORTED_LOCALES as readonly string[]).includes(code))).toEqual([]);
    for (const copy of Object.values(all)) {
      expect(Object.keys(copy).sort()).toEqual(["back", "opening", "retry", "sessionMissing"]);
      for (const text of Object.values(copy)) expect(text.trim()).not.toBe("");
    }
  });

  function runBoot(language: string): { status: string; retry: string; back: string } {
    const nodes: Record<string, { textContent: string; hidden?: boolean; setAttribute: () => void; className?: string; addEventListener: () => void }> = {};
    for (const id of ["native-entry-status", "native-entry-actions", "native-entry-retry", "native-entry-back"]) {
      nodes[id] = { textContent: "", setAttribute: () => undefined, addEventListener: () => undefined };
    }
    nodes[NATIVE_ENTRY_COPY_ID] = { textContent: NATIVE_ENTRY_COPY_JSON, setAttribute: () => undefined, addEventListener: () => undefined };
    const memory = { getItem: () => null, setItem: () => undefined };
    const env = {
      document: { getElementById: (id: string) => nodes[id] ?? null, cookie: "" },
      navigator: { language, userAgent: "Mozilla/5.0 KaifyNative" },
      location: { hash: "", pathname: "/login/native-entry", replace: () => undefined, reload: () => undefined },
      history: { replaceState: () => undefined },
      sessionStorage: memory,
      localStorage: memory,
    };
    new Function(...Object.keys(env), NATIVE_ENTRY_BOOT_SCRIPT)(...Object.values(env));
    return {
      status: nodes["native-entry-status"]!.textContent,
      retry: nodes["native-entry-retry"]!.textContent,
      back: nodes["native-entry-back"]!.textContent,
    };
  }

  it("ships English markup", () => {
    const html = nativeSessionHandoffHtml({ accessToken: "a", refreshToken: "b" });
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("Opening Kaify…");
    expect(html.split("<script>")[0]).not.toMatch(TURKISH_LETTERS);
  });

  it("shows English to an English device and Turkish to a Turkish one", () => {
    expect(runBoot("en-US")).toEqual({
      status: "Your session details are missing. Close the app and open it again.",
      retry: "Try again",
      back: "Back to sign-in",
    });
    expect(runBoot("tr-TR")).toEqual({
      status: "Oturum bilgisi eksik. Uygulamayı kapatıp tekrar aç.",
      retry: "Tekrar dene",
      back: "Girişe dön",
    });
    expect(runBoot("xx-XX").retry).toBe("Try again");
  });
});

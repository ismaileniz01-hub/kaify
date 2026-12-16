import { describe, expect, it } from "vitest";
import { buildContentSecurityPolicy, buildCspReportingEndpoints, generateCspNonce } from "@/lib/security/csp";
import { NATIVE_ENTRY_BOOT_CSP_HASH } from "@/lib/native/native-entry-boot";

describe("buildContentSecurityPolicy", () => {
  const nonce = "test-nonce-123";
  const csp = buildContentSecurityPolicy(nonce);

  it("embeds the nonce in the script-src directive", () => {
    expect(csp).toContain(`'nonce-${nonce}'`);
  });

  it("lets only product pages compile WebAssembly (live form check)", () => {
    expect(csp).toContain("'wasm-unsafe-eval'");
    expect(buildContentSecurityPolicy(null)).not.toContain("wasm-unsafe-eval");
  });

  it("includes core hardening directives", () => {
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
  });

  it("allows service workers and manifest for PWA push", () => {
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("manifest-src 'self'");
  });

  it("allows blob media and workers for Web Speech API", () => {
    expect(csp).toContain("media-src 'self' blob:");
    expect(csp).toContain("https://*.google.com");
  });

  it("permits Supabase in connect-src", () => {
    expect(csp).toContain("https://*.supabase.co");
  });

  it("allows Termly on legal pages only", () => {
    const legal = buildContentSecurityPolicy(nonce, { legalEmbed: true });
    expect(legal).toContain("https://app.termly.io");
  });

  it("no longer allows Paddle or ProfitWell (Creem checkout is a redirect)", () => {
    for (const policy of [csp, buildContentSecurityPolicy(null)]) {
      expect(policy).not.toMatch(/paddle.com|profitwell.com/);
    }
  });

  it("dynamic (product) CSP requires a nonce and omits script unsafe-inline", () => {
    expect(csp).toContain(`'nonce-${nonce}'`);
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain(`'${NATIVE_ENTRY_BOOT_CSP_HASH}'`);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  });

  it("static (marketing) CSP has no nonce but keeps host allowlist and hardening", () => {
    const staticCsp = buildContentSecurityPolicy(null);
    expect(staticCsp).not.toContain("'nonce-");
    expect(staticCsp).not.toContain("'strict-dynamic'");
    expect(staticCsp).toMatch(/script-src 'self' 'unsafe-inline'/);
    expect(staticCsp).toContain("https://cdn.sender.net");
    expect(staticCsp).toContain("object-src 'none'");
    expect(staticCsp).toContain("frame-ancestors 'none'");
  });

  it("declares CSP reporting without weakening object-src", () => {
    expect(csp).toContain("report-uri /api/security/csp-report");
    expect(csp).toContain("report-to csp-endpoint");
    expect(csp).toContain("object-src 'none'");
    expect(buildCspReportingEndpoints()).toContain("/api/security/csp-report");
  });
});

describe("generateCspNonce", () => {
  it("produces non-empty, unique base64 values", () => {
    const a = generateCspNonce();
    const b = generateCspNonce();
    expect(a.length).toBeGreaterThan(0);
    expect(a).not.toBe(b);
  });
});

// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * KVKK / GDPR: a privacy notice is read, not accepted; the Terms are accepted;
 * consent to health data is a third, free choice that can be refused.
 */
const state = vi.hoisted(() => ({
  lang: "en",
  path: "/home",
  status: { termsPrivacy: true, aiHealth: true, photoAnalysis: false },
  post: vi.fn(async () => ({})),
}));

vi.mock("@/lib/lang-context", () => ({
  useLang: () => ({ lang: state.lang, t: (key: string) => key }),
}));
vi.mock("@/lib/native/platform", () => ({ useNativeApp: () => false }));
vi.mock("@/lib/native/native-entry-boot", () => ({ hasNativeHandoffClient: () => true }));
vi.mock("@/lib/supabase/client", () => ({ tryCreateBrowserSupabaseClient: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => state.path }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/lib/api/client", () => ({ apiGet: async () => state.status, apiPost: state.post }));
vi.mock("@/components/ui/MotionDialog", () => ({
  MotionDialog: ({ open, children }: { open: boolean; children: ReactNode }) =>
    open ? <div role="dialog">{children}</div> : null,
}));

import { LegalConsentCheckbox } from "@/components/auth/AuthModeToggle";
import { AiConsentGate } from "@/components/consent/AiConsentGate";
import { announceMissingConsent } from "@/lib/legal/consent-prompt";

let host: HTMLDivElement;
let root: Root;

async function show(node: ReactNode) {
  await act(async () => root.render(node));
  await act(async () => {});
}
const boxes = () => [...host.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
const links = (el: ParentNode) => [...el.querySelectorAll("a")].map((a) => a.getAttribute("href"));
const button = (text: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === text)!;
const click = (el: HTMLElement) => act(async () => el.click());

function timeZone(zone: string) {
  const real = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(function (
    this: Intl.DateTimeFormat,
  ) {
    return { ...real.call(this), timeZone: zone };
  });
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  state.lang = "en";
  state.path = "/home";
  state.status = { termsPrivacy: true, aiHealth: true, photoAnalysis: false };
  state.post.mockClear();
  timeZone("Europe/Berlin");
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

describe("signup boxes", () => {
  it("accepts the Terms and confirms the notice in two separate boxes", async () => {
    const onChange = vi.fn();
    await show(<LegalConsentCheckbox checked={false} onChange={onChange} />);
    const [terms, notice] = [...host.querySelectorAll("label")];
    expect(links(terms!)).toEqual(["/terms", "/disclaimer"]);
    expect(links(notice!)).toEqual(["/privacy"]);
    await click(boxes()[0]!);
    expect(onChange).toHaveBeenLastCalledWith(false);
    await click(boxes()[1]!);
    expect(onChange).toHaveBeenLastCalledWith(true);
    await click(boxes()[0]!);
    expect(onChange).toHaveBeenLastCalledWith(false);
  });

  it.each([
    ["Turkish language", "tr", "Europe/Berlin", true],
    ["device in Türkiye", "en", "Europe/Istanbul", true],
    ["everybody else", "de", "Europe/Berlin", false],
  ])("KVKK notice link: %s", async (_name, lang, zone, shown) => {
    state.lang = lang;
    timeZone(zone);
    await show(<LegalConsentCheckbox checked={false} onChange={() => {}} />);
    expect(links(host).includes("/kvkk")).toBe(shown);
  });
});

describe("in-app consent dialog", () => {
  it("asks for the Terms first and for health data on its own afterwards", async () => {
    state.status = { termsPrivacy: false, aiHealth: false, photoAnalysis: false };
    await show(<AiConsentGate />);
    expect(host.textContent).toContain("consent.terms.title");
    expect(host.textContent).not.toContain("consent.ai.health");
    for (const box of boxes()) await click(box);
    await click(button("consent.terms.accept"));
    expect(state.post).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain("consent.ai.health");
    expect(boxes().some((b) => b.checked)).toBe(false);
  });

  it("lets a member refuse, remembers it, and records nothing", async () => {
    state.status = { termsPrivacy: true, aiHealth: false, photoAnalysis: false };
    await show(<AiConsentGate />);
    await click(button("consent.later"));
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(state.post).not.toHaveBeenCalled();

    state.path = "/analytics";
    await show(<AiConsentGate />);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    state.path = "/chat/kai";
    await show(<AiConsentGate />);
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it("never blocks settings, where the account can be deleted", async () => {
    state.status = { termsPrivacy: false, aiHealth: false, photoAnalysis: false };
    state.path = "/settings/security";
    await show(<AiConsentGate />);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it("opens again when something the member did needs the consent", async () => {
    await show(<AiConsentGate />);
    const error = { code: "FORBIDDEN", details: { reason: "consent_required", consentType: "ai_health" } };
    await act(async () => announceMissingConsent("/api/health/steps", "POST", error));
    await act(async () => announceMissingConsent("/api/analytics/pending", "GET", error));
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => announceMissingConsent("/api/workout/session", "POST", error));
    expect(host.textContent).toContain("consent.ai.health");
  });
});

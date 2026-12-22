import { test, expect } from "@playwright/test";

/**
 * Public smoke — no auth fixtures required.
 * Auth OTP→session path: see `e2e/auth-otp.spec.ts` (E2E_AUTH_ENABLED staging gate).
 */
test.describe("public smoke", () => {
  test("landing renders brand and main landmark", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#main-content")).toBeVisible();
    await expect(page.getByRole("link", { name: /skip to content/i })).toBeAttached();
  });

  test("health endpoint is reachable", async ({ request }) => {
    const res = await request.get("/api/health", {
      headers: { "User-Agent": "Mozilla/5.0 KaifyE2E" },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body).toHaveProperty("status");
  });

  test("login page is reachable", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("body")).toBeVisible();
  });

  test("cookie banner enters and exits with premium presence", async ({ page }) => {
    await page.goto("/");
    const banner = page.getByRole("dialog", {
      name: /cookie|privacy|çerez/i,
    });
    await expect(banner).toBeVisible();
    await expect(banner).toHaveClass(/motion-sheet/);
    await expect(banner).toHaveAttribute("data-state", "entered");

    await banner
      .getByRole("button", { name: /reject|reddet|decline/i })
      .click();
    await expect(banner).toBeHidden({ timeout: 1_000 });
  });

  test("reduced motion skips the intro and stills the Kai stage", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/login");
    await expect(page.locator(".kstage .intro")).toBeHidden();
    const animationName = await page
      .locator(".kstage .kai-breathe")
      .first()
      .evaluate((element) => getComputedStyle(element).animationName);
    expect(animationName).toBe("none");
  });

  test("first visit shows the intro, and skip opens the sign-in card", async ({ page }) => {
    await page.goto("/login");
    const skip = page.getByRole("button", { name: /skip|geç/i });
    await expect(skip).toBeVisible();
    await skip.click();
    await expect(page.getByRole("link", { name: /create account|hesap oluştur/i })).toBeVisible();
    await page.reload();
    await expect(page.locator(".kstage .intro")).toBeHidden();
  });

  // The dictionary loads after the first paint. Kai must keep moving and switch
  // language then, not freeze with closed eyes and English lines.
  test("Kai stays alive and speaks Turkish after the language loads", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem("kaify-lang", "tr");
      localStorage.setItem("kaify.intro.v1", "1");
    });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Tekrar hoş geldin.", level: 2 })).toBeVisible();
    await expect(page.locator(".kstage .say span")).toHaveText("Selam, ben Kai. Tekrar hoş geldin.");
    await expect(page.locator('.kstage [data-label="coaches"]')).toHaveText("KOÇLAR");
    await expect(page.locator("#ks-week > *")).toHaveCount(4);
    await expect(page.locator("#ks-eLup")).toHaveAttribute("d", /^M/);
    const pulse = () =>
      page.locator(".kstage .ecg svg").evaluate((el) => getComputedStyle(el).transform);
    const before = await pulse();
    await expect.poll(pulse).not.toBe(before);
  });

  // A per-frame loop that never stops dropped slow phones to a few frames a
  // second. Kai may draw while he moves, then the page has to go quiet.
  test("a resting Kai asks for no frames", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem("kaify.intro.v1", "1");
      const w = window as Window & { __frames?: number };
      w.__frames = 0;
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        w.__frames = (w.__frames ?? 0) + 1;
        return raf(cb);
      };
    });
    await page.goto("/login");
    await expect(page.locator(".kstage .say.on")).toBeVisible();
    const framesIn400ms = () =>
      page.evaluate(async () => {
        const w = window as Window & { __frames?: number };
        const start = w.__frames ?? 0;
        await new Promise((resolve) => setTimeout(resolve, 400));
        return (w.__frames ?? 0) - start;
      });
    await expect.poll(framesIn400ms, { timeout: 15_000, intervals: [50] }).toBe(0);
  });

  test("a first visitor waits on the intro, never on a form that gets covered", async ({ page }) => {
    await page.route("**/_next/static/chunks/**", (route) => route.abort());
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await expect(page.locator(".kstage .intro")).toBeVisible();
    await page.evaluate(() => localStorage.setItem("kaify.intro.v1", "1"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator(".kstage .intro")).toBeHidden();
  });

  // Two transform animations on one element run on the main thread, so the
  // dots froze for a second whenever the page was busy loading.
  test("each moving piece of the intro has a single transform animation", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator(".kstage .intro.on")).toBeVisible();
    await page.locator(".kstage .intro").dispatchEvent("click");
    await expect(page.locator(".kstage .intro.wait")).toHaveCount(0);
    const perElement = await page.evaluate(() => {
      const intro = document.querySelector(".kstage .intro")!;
      const counts = new Map<Element, number>();
      for (const animation of intro.getAnimations({ subtree: true })) {
        const effect = animation.effect as KeyframeEffect;
        if (!effect.target || effect.pseudoElement) continue;
        if (!effect.getKeyframes().some((k) => "transform" in k || "translate" in k)) continue;
        counts.set(effect.target, (counts.get(effect.target) ?? 0) + 1);
      }
      return [...counts.values()];
    });
    expect(perElement.length).toBeGreaterThan(15);
    expect(Math.max(...perElement)).toBe(1);
  });

  for (const [lang, width] of [["de", 360], ["bn", 320], ["ar", 360]] as const) {
    test(`Kai's bubble stays clear of the top row and the card (${lang}, ${width} px)`, async ({ page }) => {
      await page.setViewportSize({ width, height: 760 });
      await page.addInitScript((code) => {
        localStorage.setItem("kaify-lang", code);
        localStorage.setItem("kaify.intro.v1", "1");
      }, lang);
      await page.goto("/login?reason=expired");
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.locator(".kstage .say.on")).toBeVisible();
      await expect(page.locator(".kstage .say span")).not.toHaveText(/subscription/);
      await expect
        .poll(() =>
          page.evaluate(() => {
            const box = (sel: string) => document.querySelector(sel)!.getBoundingClientRect();
            const say = box(".kstage .say");
            return (
              say.top >= box(".kstage .hud").bottom &&
              say.bottom <= box(".kstage .card").top &&
              say.right <= window.innerWidth
            );
          }),
        )
        .toBe(true);
      const letters = await page.evaluate(() => {
        (document.querySelector(".kstage .intro") as HTMLElement).style.display = "block";
        return [...document.querySelectorAll("#ks-iword span")].map((n) => n.getBoundingClientRect().left);
      });
      expect(letters).toEqual([...letters].sort((a, b) => a - b));
    });
  }

  test("renewing: pricing asks to sign in first, then lets the member pick a plan", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("kaify-lang", "en");
      localStorage.setItem("kaify.intro.v1", "1");
    });
    let signedIn = false;
    await page.route(/\/api\/(v1\/)?profile$/, (route) =>
      signedIn
        ? route.fulfill({
            json: {
              success: true,
              data: { id: "u1", tier: null, tierStartedAt: "2026-01-01T00:00:00Z", subscriptionCanceled: true },
            },
          })
        : route.fulfill({ status: 401, json: { success: false, error: { code: "UNAUTHORIZED", message: "x" } } }),
    );
    await page.goto("/login?reason=expired");
    await page.getByRole("link", { name: "Renew subscription" }).click();
    await expect(page).toHaveURL(/\/pricing\?renew=1/);
    const panel = page.locator("#renew");
    await expect(panel).toContainText("Sign in with the same email first");
    await expect(panel).toBeInViewport();
    await expect(panel.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      `/login?next=${encodeURIComponent("/pricing?renew=1#renew")}`,
    );
    // A plan button also leads to sign-in, never to a second account.
    await page.locator('[data-plan-column] button', { hasText: "Start with Pro" }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fcheckout%3Fplan%3Dpro/);

    signedIn = true;
    await page.goto("/pricing?renew=1#renew");
    await expect(panel).toContainText("You're signed in. Pick a plan to renew.");
    await page.locator('[data-plan-column] button', { hasText: "Start with Pro" }).click();
    await expect(page).toHaveURL(/\/checkout\?plan=pro/);
  });

  test("the first-visit intro keeps playing after the language loads", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("kaify-lang", "tr"));
    await page.goto("/login");
    await expect(page.locator("#ks-iskip")).toHaveText("GEÇ");
    await page.locator("#ks-iskip").click();
    await expect(page.locator(".kstage .intro")).toBeHidden();
    await expect(page.locator("#ks-week > *")).toHaveCount(4);
  });

  test("in-app navigation exposes immediate route progress", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("kaify.intro.v1", "1"));
    await page.goto("/login");
    const progress = page.locator(".route-progress");
    await expect(progress).toHaveAttribute("aria-hidden", "true");

    await page.route("**/signup**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 250));
      await route.continue();
    });

    // Answer the cookie banner first: it sits over the bottom of the card.
    await page
      .getByRole("dialog", { name: /cookie|çerez/i })
      .getByRole("button", { name: /reject|reddet|decline/i })
      .click();
    await page.getByRole("link", { name: /create account|sign up|kayıt|hesap/i }).click();
    await expect(progress).toHaveAttribute("aria-hidden", "false");
    await expect(page).toHaveURL(/\/signup/);
  });

  test("signup wizard shows which step the visitor is on", async ({ page }) => {
    await page.goto("/signup");
    const progress = page.getByRole("progressbar");
    await expect(progress).toBeVisible();
    await expect(progress.locator(".signup-wizard-progress__fill")).toBeVisible();
    await expect(progress).toHaveAttribute("aria-valuenow", "1");
    await expect(progress).toHaveAttribute("aria-valuemax", /^[2-9]$/);
    // The bar shows it as a shape; the card says it in words.
    await expect(page.locator(".signup-wizard-card").getByText(/1 \/ \d/)).toBeVisible();
  });

  test("messages list requires sign-in", async ({ page }) => {
    await page.goto("/messages");
    await expect(page).toHaveURL(/\/login/);
  });
});

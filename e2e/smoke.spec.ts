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
    await page.addInitScript(() => {
      localStorage.setItem("kaify-lang", "tr");
      localStorage.setItem("kaify.intro.v1", "1");
    });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Tekrar hoş geldin.", level: 2 })).toBeVisible();
    await expect(page.locator(".kstage .say span")).toHaveText("Selam, ben Kai. Tekrar hoş geldin.");
    await expect(page.locator('.kstage [data-label="coaches"]')).toHaveText("KOÇLAR");
    await expect(page.locator("#ks-week > *")).toHaveCount(4);
    const pulse = () => page.locator("#ks-ecg").getAttribute("d");
    const before = await pulse();
    expect(before).toBeTruthy();
    await expect.poll(pulse).not.toBe(before);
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

  test("signup wizard exposes sticky progress wayfinding", async ({ page }) => {
    await page.goto("/signup");
    const progress = page.getByRole("progressbar");
    await expect(progress).toBeVisible();
    await expect(progress.locator(".signup-wizard-progress__fill")).toBeVisible();
    await expect(progress).toHaveClass(/signup-wizard-progress-sticky/);
  });

  test("messages list requires sign-in", async ({ page }) => {
    await page.goto("/messages");
    await expect(page).toHaveURL(/\/login/);
  });
});

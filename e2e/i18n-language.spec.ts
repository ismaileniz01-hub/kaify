import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test, expect } from "@playwright/test";

// Its own address: the page rate limit is per IP and the other specs share one.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.17" } });

/** The texts of the public site, so a test never keeps an old sentence alive. */
const site = (lang: string) =>
  JSON.parse(readFileSync(join(process.cwd(), `lib/lang/site/${lang}.json`), "utf8")) as Record<string, string>;

async function setLang(page: import("@playwright/test").Page, lang: string) {
  await page.addInitScript((code) => {
    window.localStorage.setItem("kaify-lang", code);
    document.cookie = `kaify-lang=${code}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }, lang);
}

test.describe("language smoke", () => {
  test("Turkish landing stays single-language in the hero", async ({ page }) => {
    await setLang(page, "tr");
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(page.getByRole("link", { name: "İçeriğe geç" })).toBeAttached();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(site("tr")["site.hero.title"]!);
    const text = await page.locator("#main-content").innerText();
    for (const [key, english] of Object.entries(site("en"))) {
      if (/^site\.(hero|coaches|kai|team|faq)\..*(title|body)$/.test(key)) expect(text, key).not.toContain(english);
    }
  });

  test("English landing keeps English skip + html lang", async ({ page }) => {
    await setLang(page, "en");
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("link", { name: /skip to content/i })).toBeAttached();
  });

  test("German login page respects cookie language", async ({ page }) => {
    await setLang(page, "de");
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
    const body = (await page.locator("body").innerText()).toLowerCase();
    expect(body).not.toMatch(/\bsign in to continue\b/);
  });

  test("Arabic sets rtl document direction", async ({ page }) => {
    await setLang(page, "ar");
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  test("Arabic login and pricing keep rtl", async ({ page }) => {
    await setLang(page, "ar");
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.goto("/pricing");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator("main").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: /something went wrong/i })).toHaveCount(0);
  });

  test("pricing follows Turkish cookie without English hero leftovers", async ({
    page,
  }) => {
    await setLang(page, "tr");
    await page.goto("/pricing");
    await expect(page.locator("html")).toHaveAttribute("lang", "tr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(site("tr")["site.price.title"]!);
    const text = await page.locator("body").innerText();
    expect(text).not.toContain(site("en")["site.price.title"]);
    expect(text).not.toContain(site("en")["site.price.recommended"]);
  });
});

import { expect, test } from "@playwright/test";
import { dismissCookies, fakeSignedIn, sent } from "./fake-api";

// Its own address: the page rate limit is per IP and the other specs share one.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.8" }, timezoneId: "UTC" });

test.describe("settings", () => {
  test("every row on the first screen leads somewhere or changes something", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await page.goto("/settings");
    await dismissCookies(page);
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    for (const [name, href] of [
      ["Personal details", "/settings/profile"],
      ["Privacy and security", "/settings/security"],
      ["Notifications", "/settings/notifications"],
      ["Help and contact", "/settings/contact"],
    ] as const) {
      await expect(page.locator("main").getByRole("link", { name })).toHaveAttribute("href", href);
    }

    await page.getByRole("switch", { name: "Sounds" }).click();
    await expect(page.getByRole("switch", { name: "Sounds" })).not.toBeChecked();
    await expect(page.locator(".st-saved svg")).toBeVisible();
    expect(sent(api, "PATCH /api/settings")).toEqual([{ soundEffects: false, chatSounds: false }]);
    expect(await page.evaluate(() => localStorage.getItem("kaify-chat-sfx-enabled"))).toBe("false");

    await page.getByRole("button", { name: /Imperial/ }).click();
    await expect.poll(() => sent(api, "PATCH /api/settings").at(-1)).toEqual({ unitSystem: "imperial" });
  });

  test("a language chosen in the sheet changes the screen and the profile", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await page.goto("/settings");
    await dismissCookies(page);
    await page.getByRole("button", { name: /^Language/ }).click();
    await page.getByRole("searchbox").fill("türk");
    await page.getByRole("option", { name: /Türkçe/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Ayarlar" })).toBeVisible();
    await expect.poll(() => sent(api, "PATCH /api/profile").at(-1)).toEqual({ locale: "tr" });
  });

  test("a switch that cannot be saved goes back and says so", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await page.goto("/settings/notifications");
    await dismissCookies(page);
    const water = page.getByRole("switch", { name: "Water reminder" });
    await expect(water).toBeChecked();
    api.failing.add("PATCH /api/settings");
    await water.click();
    await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
    await expect(water).toBeChecked();

    api.failing.clear();
    await water.click();
    await expect(water).not.toBeChecked();
    expect(api.settings.waterReminder).toBe(false);
  });

  test("quiet hours can be turned on, moved and turned off", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await page.goto("/settings/notifications");
    await dismissCookies(page);
    const quiet = page.getByRole("switch", { name: /night/i });
    await quiet.click();
    await expect.poll(() => sent(api, "PATCH /api/settings")).toEqual([{ quietHoursStart: 23, quietHoursEnd: 8 }]);
    await page.getByLabel("Until").selectOption("7");
    await expect.poll(() => api.settings.quietHoursEnd).toBe(7);
    await quiet.click();
    await expect.poll(() => api.settings.quietHoursStart).toBeNull();
    expect(api.settings.quietHoursEnd).toBeNull();
  });

  test("personal details: typed text is checked, saved once and in the right units", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await page.goto("/settings/profile");
    await dismissCookies(page);
    const weight = page.getByLabel(/^Weight/);
    await expect(weight).toHaveValue("66.4");
    const save = page.getByRole("button", { name: "Save" });
    await weight.fill("abc");
    await save.click();
    await expect(page.getByText("Please check your weight.")).toBeVisible();
    expect(sent(api, "PATCH /api/profile")).toEqual([]);

    await weight.fill("70,5");
    await page.getByLabel("Health conditions").fill("Asthma");
    await save.click();
    await expect.poll(() => sent(api, "PATCH /api/profile")).toEqual([{ weightKg: 70.5, healthConditions: "Asthma" }]);
    await expect(weight).toHaveValue("70.5");

    await page.getByLabel(/training days/i).selectOption("5");
    await expect.poll(() => sent(api, "PATCH /api/profile").at(-1)).toEqual({ trainingDaysPerWeek: 5 });
  });

  test("privacy: devices, consent and the data file", async ({ page }) => {
    const api = await fakeSignedIn(page);
    const other = { id: "00000000-0000-4000-8000-0000000000a2", label: "Windows · Chrome", kind: "computer", current: false };
    const here = { id: "00000000-0000-4000-8000-0000000000a1", label: "iPhone · Kaify", kind: "phone", current: true };
    let devices = [here, other];
    api.answers["GET /api/session/devices"] = () => ({
      available: true,
      devices: devices.map((device) => ({ ...device, lastSeenAt: new Date().toISOString() })),
    });
    api.answers["DELETE /api/session/devices"] = (body) => {
      devices = devices.filter((device) => device.id !== body.id);
      return { revoked: true };
    };
    let verified = false;
    api.answers["POST /api/auth/step-up/verify"] = () => {
      verified = true;
      return {};
    };
    api.answers["GET /api/profile/export"] = () => (verified ? { ok: 1 } : new Error("STEP_UP_REQUIRED"));

    await page.goto("/settings/security");
    await dismissCookies(page);
    await expect(page.getByText("This device")).toBeVisible();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await expect(page.getByText("Windows · Chrome")).toBeHidden();
    expect(sent(api, "DELETE /api/session/devices")).toEqual([{ id: other.id }]);

    // The old "hide me on the leaderboards" switch: the board names countries, not people.
    await expect(page.getByText(/leaderboards/i)).toHaveCount(0);

    await page.getByRole("button", { name: "Withdraw" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Withdraw" }).click();
    await expect.poll(() => sent(api, "DELETE /api/consent")).toHaveLength(1);
    await expect(page.getByText("Chat asks for it when you need it.")).toBeVisible();

    await page.getByRole("button", { name: /Download my data/ }).click();
    await page.getByRole("button", { name: /send/i }).click();
    await page.getByLabel(/code/i).fill("123456");
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /verify/i }).click();
    expect((await download).suggestedFilename()).toBe("kaify-export.json");
  });

  test("deleting the account needs the typed word", async ({ page }) => {
    const api = await fakeSignedIn(page);
    await page.goto("/settings/security");
    await dismissCookies(page);
    await page.getByRole("button", { name: /Delete account/ }).click();
    const submit = page.getByRole("button", { name: /Delete my account/i });
    await expect(submit).toBeDisabled();
    await page.getByPlaceholder("DELETE").fill("DELETE");
    await submit.click();
    await expect.poll(() => sent(api, "DELETE /api/profile")).toEqual([{ confirm: "DELETE", reason: "" }]);
  });

  test("the old account page opens settings", async ({ page }) => {
    await fakeSignedIn(page);
    await page.goto("/myaccount");
    await expect(page).toHaveURL(/\/settings$/);
  });

  test("nothing jumps while the page fills in", async ({ page }) => {
    await fakeSignedIn(page);
    await page.addInitScript(() => {
      const seen = window as unknown as { shift: number };
      seen.shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[]) seen.shift += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/settings");
    await expect(page.locator(".st-hero__usage")).toBeVisible();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.05);
  });
});

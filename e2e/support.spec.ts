import { expect, test } from "@playwright/test";
import { dismissCookies, fakeSignedIn, sent } from "./fake-api";

test.use({ extraHTTPHeaders: { "x-forwarded-for": "203.0.113.10" }, timezoneId: "UTC" });

const empty = { id: "", subject: "", status: "open", updatedAt: new Date(0).toISOString(), messages: [] };
const message = (id: string, sender: "user" | "admin", body: string) => ({
  id,
  sender,
  body,
  createdAt: new Date().toISOString(),
});

test.describe("help and contact", () => {
  test("answers first, then a message with its subject; a failed one keeps the text", async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.answers["GET /api/support"] = () => empty;
    api.answers["POST /api/support"] = (body) => ({
      ...empty,
      id: "t1",
      messages: [message("m1", "user", String(body.message))],
    });
    await page.goto("/settings/contact");
    await dismissCookies(page);

    const question = page.getByRole("button", { name: "How do I cancel my plan?" });
    await question.click();
    await expect(question).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("link", { name: "Open the page" })).toHaveAttribute("href", "/membership");

    const box = page.getByRole("textbox");
    await page.getByRole("button", { name: "Payment" }).click();
    await box.fill("Paid twice");
    api.failing.add("POST /api/support");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
    await expect(box).toHaveValue("Paid twice");

    api.failing.clear();
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByRole("log")).toContainText("Paid twice");
    await expect(box).toHaveValue("");
    expect(sent(api, "POST /api/support").at(-1)).toEqual({ message: "Paid twice", topic: "payment" });
  });

  test("an answer appears by itself, and a closed talk opens again", async ({ page }) => {
    const api = await fakeSignedIn(page);
    const messages = [message("m1", "user", "Hello")];
    let status = "open";
    api.answers["GET /api/support"] = () => ({ ...empty, id: "t1", status, messages });
    api.answers["POST /api/support"] = (body) => {
      status = "open";
      messages.push(message("m3", "user", String(body.message)));
      return { ...empty, id: "t1", status, messages };
    };
    await page.goto("/settings/contact");
    await dismissCookies(page);
    await expect(page.getByRole("log")).toContainText("Hello");

    messages.push(message("m2", "admin", "We fixed it"));
    status = "closed";
    // Coming back to the app looks for news at once.
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.getByRole("log")).toContainText("We fixed it");
    await expect(page.getByText("This conversation is closed.")).toBeVisible();

    await page.getByRole("textbox").fill("Thanks");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("This conversation is closed.")).toBeHidden();
    await expect(page.getByRole("log")).toContainText("Thanks");
  });
});

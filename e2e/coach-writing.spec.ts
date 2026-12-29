import { expect, test } from "@playwright/test";
import { fakeSignedIn } from "./fake-api";

const REPLY = "Good set today. Rest two minutes, then do three sets of eight. Keep your back straight and breathe out on the way up.";

/** The whole reply in one piece, as the server often sends it. */
const stream = (text: string) =>
  [
    ["delta", { content: text }],
    ["done", { messageId: "00000000-0000-4000-8000-0000000000c1", userMessageId: "00000000-0000-4000-8000-0000000000c2", messageType: "text", content: text }],
  ]
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join("");

for (const coach of ["alex", "maya", "leo", "kai"]) {
  test(`${coach} writes a reply word by word, in one bubble`, async ({ page }) => {
    const api = await fakeSignedIn(page);
    api.answers[`GET /api/chat/${coach}`] = () => ({ messages: [], hasMore: false });
    await page.route(new RegExp(`/api/(v1/)?chat/${coach}$`), async (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 200, contentType: "text/event-stream", body: stream(REPLY) })
        : route.fallback(),
    );
    await page.goto(`/chat/${coach}`);
    await page.getByRole("textbox").fill("Hi");
    const seen: number[] = [];
    await page.getByRole("textbox").press("Enter");
    const words = page.locator(`.coach-word[data-writer="${coach}"]`);
    await expect(async () => {
      seen.push(await words.count());
      expect(seen.at(-1)).toBe(REPLY.split(" ").length);
    }).toPass({ intervals: [60], timeout: 6_000 });
    const steps = new Set(seen.filter((n) => n > 0));
    expect(steps.size, `word counts seen: ${seen}`).toBeGreaterThan(3); // it grew in steps
    expect(seen).toEqual([...seen].sort((a, b) => a - b)); // and never started over
    await expect(page.locator('.chat-bubble[data-side="coach"]')).toHaveCount(1);
    await expect(page.locator('.chat-bubble[data-side="coach"]')).toContainText(REPLY);
  });
}

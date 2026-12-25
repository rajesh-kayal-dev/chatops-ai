import { expect, test } from "@playwright/test";

test("text, image and error remain paired after refresh", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  await page.route("**/api/auth/me", (r) => r.fulfill({ json: { id: 1, name: "Test User", role: "USER", email: "test@example.invalid" } }));
  const image = { id: "abcdef01-1234-1234-1234-123456789012", prompt: "Draw a cat", provider: "cloudflare", model: "flux", url: "data:image/png;base64,iVBORw0KGgo=", width: 1024, height: 1024, createdAt: "2026-01-01T00:00:00Z" };
  const messages = [
    { id: 1, role: "user", content: "Hello", kind: "text" },
    { id: 2, role: "assistant", content: "Hi there", kind: "text" },
    { id: 3, role: "user", content: "Draw a cat", kind: "text" },
    { id: 4, role: "assistant", content: "Image generated", kind: "image", image },
    { id: 5, role: "user", content: "Draw a dog", kind: "text" },
    { id: 6, role: "assistant", content: "Image abhi nahi ban paayi. Dobara try karein ya dusra model chunein.", kind: "error", metadata: { imageError: { code: "IMAGE_UNAVAILABLE", message: "Image abhi nahi ban paayi. Dobara try karein ya dusra model chunein.", retryable: true, prompt: "Draw a dog", model: "auto" } } },
  ];
  let sent = 0;
  await page.route("**/api/conversations", (r) => r.fulfill({ json: sent ? [{ id: 30, title: "Hello" }] : [] }));
  const stream = (events: object[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
  await page.route("**/api/chat/stream", (r) => {
    sent++;
    return r.fulfill({ contentType: "text/event-stream", body: stream([
      { type: "conversation", conversation_id: 30, title: "Hello" },
      { type: "completed", conversation_id: 30, user_message_id: 1, message_id: 2, response: "Hi there", title: "Hello" },
    ]) });
  });
  const requests: { model: string; retry_message_id?: number; prompt: string }[] = [];
  await page.route("**/api/images/generate", (r) => {
    requests.push(r.request().postDataJSON() as typeof requests[number]);
    return r.fulfill({ json: { jobId: String(++sent), conversationId: 30, title: "Hello" } });
  });
  const dogImage = { ...image, id: "abcdef02-1234-1234-1234-123456789012", prompt: "Draw a dog" };
  await page.route("**/api/images/jobs/*/events", (r) => {
    if (sent === 5) messages[5] = { id: 6, role: "assistant", content: "Image generated", kind: "image", image: dogImage };
    return r.fulfill({ contentType: "text/event-stream", body: stream([
      sent === 2 ? { type: "done", image, conversationId: 30, messageId: 4 }
        : sent === 5 ? { type: "done", image: dogImage, conversationId: 30, messageId: 6 }
        : { type: "error", error: { code: "IMAGE_UNAVAILABLE", message: "Image abhi nahi ban paayi. Dobara try karein ya dusra model chunein.", retryable: true }, conversationId: 30, messageId: 6 },
    ]) });
  });
  await page.route("**/api/chats/30", (r) => r.fulfill({ json: { id: 30, title: "Hello", messages, documents: [] } }));
  await page.route("**/api/images", (r) => r.fulfill({ json: sent === 5 ? [dogImage, image] : [image] }));
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await expect(input).toBeEnabled();
  await input.fill("Hello"); await input.press("Enter");
  await expect(page.getByText("Hi there", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Generate image" }).click();
  await input.fill("Draw a cat"); await input.press("Enter");
  await expect(page.locator(".img-gen-thumb-wrap")).toHaveCount(1);
  await input.fill("Draw a dog"); await input.press("Enter");
  await expect(page.locator("article.assistant.is-error")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("article.user")).toHaveText(["Hello", "Draw a cat", "Draw a dog"]);
  await expect(page.locator(".chat-stream > :is(article, figure)")).toHaveCount(6);
  await expect(page.locator(".chat-stream > :nth-child(6)")).toContainText("Image abhi nahi ban paayi.");
  await expect(page.getByRole("button", { name: "Hello", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByRole("button", { name: "Use Cloudflare" })).toBeVisible();
  await page.getByRole("button", { name: "Use Cloudflare" }).click();
  await expect(page.locator(".img-gen-thumb-wrap")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Retry", exact: true })).toHaveCount(0);
  expect(requests.slice(-2).map(({ model, retry_message_id, prompt }) => ({ model, retry_message_id, prompt }))).toEqual([
    { model: "auto", retry_message_id: 6, prompt: "Draw a dog" },
    { model: "cloudflare", retry_message_id: 6, prompt: "Draw a dog" },
  ]);
  await page.reload();
  await expect(page.locator(".img-gen-thumb-wrap")).toHaveCount(2);
  await expect(page.locator("article.user")).toHaveText(["Hello", "Draw a cat", "Draw a dog"]);
  await page.getByRole("link", { name: "Library" }).click();
  await expect(page.locator(".image-library-item")).toHaveCount(2);
  await page.locator(".image-library-item").first().click();
  await expect(page.getByRole("complementary", { name: "Image viewer" })).toBeVisible();
});

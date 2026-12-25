import { expect, test } from "@playwright/test";

test("image prompts stay ordered and restore with their images", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  await page.route("**/api/auth/me", (route) => route.fulfill({ json: { id: 1, name: "Test User", email: "test@example.invalid", role: "USER" } }));
  await page.route("**/api/conversations", (route) => route.fulfill({ json: current ? [{ id: 30, title: "hi" }] : [] }));
  const prompts = ["hi", "tiger and santa close", "dog and cat fight"];
  const saved: { id: number; role: string; content: string; image?: object }[] = [];
  let release: (() => void) | undefined;
  let current = 0;
  await page.route("**/api/images/generate", async (route) => {
    const body = route.request().postDataJSON() as { prompt: string; conversation_id?: number };
    expect(body.prompt).toBe(prompts[current]);
    if (current) expect(body.conversation_id).toBe(30);
    await route.fulfill({ json: { jobId: String(current), conversationId: 30, title: "hi" } });
  });
  await page.route("**/api/images/jobs/*/events", async (route) => {
    const index = current;
    await new Promise<void>((resolve) => { release = resolve; });
    const prompt = prompts[index];
    const image = { id: `abcdef0${index}-1234-1234-1234-123456789012`, prompt, provider: "cloudflare", model: "flux-1-schnell", url: "data:image/png;base64,iVBORw0KGgo=", width: 1024, height: 1024, createdAt: "2026-01-01T00:00:00Z" };
    saved.push({ id: index * 2 + 1, role: "user", content: prompt }, { id: index * 2 + 2, role: "assistant", content: "Image generated", image });
    await route.fulfill({ contentType: "text/event-stream", body: [
      { type: "progress", progress: 70 }, { type: "progress", progress: 20 },
      { type: "done", image, conversationId: 30, title: "Images" },
    ].map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") });
  });
  let detailLoads = 0;
  await page.route("**/api/chats/30", (route) => {
    detailLoads++;
    return route.fulfill({ json: { id: 30, title: "hi", messages: saved, documents: [] } });
  });
  await page.route("**/api/images", (route) => route.fulfill({ json: saved.flatMap((message) => message.image ? [message.image] : []).reverse() }));
  await page.goto("/");
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await expect(input).toBeEnabled();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Generate image" }).click();
  for (const prompt of prompts) {
    await input.fill(prompt);
    await input.press("Enter");
    await expect(page.locator(".img-gen-progress-card")).toBeVisible();
    await expect(page.locator(".img-gen-progress-card .img-gen-prompt")).toHaveText(prompt);
    await expect.poll(() => Boolean(release)).toBe(true);
    release!(); release = undefined;
    await expect(page.locator(".img-gen-thumb-wrap")).toHaveCount(current + 1);
    await expect(page.getByRole("link", { name: "Download image" }).last()).toHaveAttribute("download", `${prompt.replace(/ /g, "-")}-abcdef0${current}.png`);
    current++;
  }
  await expect(page.locator(".chat-stream > article.user")).toHaveText(prompts);
  await page.reload();
  await expect(page.locator(".chat-stream > article.user")).toHaveText(prompts);
  await expect(page.locator(".img-gen-thumb-wrap")).toHaveCount(3);
  expect(detailLoads).toBe(1);
  await expect(page.getByRole("button", { name: "hi", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Library" }).click();
  await expect(page.locator(".image-library-item")).toHaveCount(3);
  await expect(page.locator(".image-library-item").first()).toContainText("dog and cat fight");
  await page.locator(".image-library-item").first().click();
  await expect(page.getByRole("complementary", { name: "Image viewer" })).toBeVisible();
});

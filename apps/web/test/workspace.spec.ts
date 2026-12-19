import { expect, test, type Page } from "@playwright/test";

const account = { id: 1, name: "Test User", email: "test@example.invalid", role: "USER" };
const conversations = [{ id: 10, title: "First conversation" }, { id: 20, title: "Second conversation" }];

async function session(page: Page) {
  // Provider and API fixtures only. These tests never access a user database.
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  await page.route("**/api/auth/me", (route) => route.fulfill({ json: account }));
  await page.route("**/api/conversations", (route) => route.fulfill({ json: conversations }));
  await page.goto("/");
  await expect(page.getByText("Test User", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "First conversation" })).toBeAttached();
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toBeEnabled();
}

test("opens the public workspace with separate login and register routes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What can I help you with?" })).toBeVisible();
  await page.screenshot({ path: "test-results/desktop-workspace.png" });
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("Hello");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Sign in to send messages");
  await page.getByRole("link", { name: "Login", exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/register$/);
});

test("loads saved messages and clears them on new chat", async ({ page }) => {
  await session(page);
  await page.route("**/api/conversations/10", (route) => route.fulfill({ json: {
    ...conversations[0], messages: [{ role: "user", content: "Saved question" }, { role: "assistant", content: "Saved answer" }],
  } }));
  await page.getByRole("button", { name: "First conversation" }).click();
  await expect(page.getByText("Saved answer", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New chat" }).click();
  await expect(page.getByText("Saved answer", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "What can I help you with?" })).toBeVisible();
});

test("ignores an older history response after selecting another conversation", async ({ page }) => {
  await session(page);
  let release!: () => void;
  const slow = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/conversations/10", async (route) => {
    await slow;
    await route.fulfill({ json: { ...conversations[0], messages: [{ role: "assistant", content: "Stale answer" }] } });
  });
  await page.route("**/api/conversations/20", (route) => route.fulfill({ json: {
    ...conversations[1], messages: [{ role: "assistant", content: "Current answer" }],
  } }));
  const first = page.waitForRequest("**/api/conversations/10");
  await page.getByRole("button", { name: "First conversation" }).click();
  await first;
  await page.getByRole("button", { name: "Second conversation" }).click();
  await expect(page.getByText("Current answer", { exact: true })).toBeVisible();
  release();
  await expect(page.getByText("Stale answer", { exact: true })).toHaveCount(0);
});

test("guards duplicate sends, preserves the conversation ID, and refreshes recents", async ({ page }) => {
  await session(page);
  let sends = 0;
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/chat/send", async (route) => {
    sends++;
    if (sends === 1) {
      expect(route.request().postDataJSON()).toEqual({ message: "Hello" });
      await pending;
    } else expect(route.request().postDataJSON()).toEqual({ message: "Follow up", conversation_id: 30 });
    await route.fulfill({ json: { conversation_id: 30, response: "A saved reply" } });
  });
  await page.route("**/api/conversations", (route) => route.fulfill({ json: [{ id: 30, title: "Hello" }, ...conversations] }));
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("Hello");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Waiting for reply…")).toBeVisible();
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "New chat" })).toBeDisabled();
  // Force another submit event while the first request is in progress.
  await page.getByRole("textbox", { name: "Message", exact: true }).evaluate((element: HTMLTextAreaElement) => element.form?.requestSubmit());
  release();
  await expect(page.getByText("A saved reply", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hello", exact: true })).toBeVisible();
  expect(sends).toBe(1);
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("Follow up");
  await page.getByRole("textbox", { name: "Message", exact: true }).press("Enter");
  await expect(page.getByText("A saved reply", { exact: true })).toHaveCount(2);
});

test("recovers from network failure without inventing a reply or losing the draft", async ({ page }) => {
  await session(page);
  await page.route("**/api/chat/send", (route) => route.abort("failed"));
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("Keep my question");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Unable to reach ChatOps");
  await expect(page.getByRole("textbox", { name: "Message", exact: true })).toHaveValue("Keep my question");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeEnabled();
  await expect(page.locator("article.assistant")).toHaveCount(0);
});

test("preserves a completed reply when refreshing history fails", async ({ page }) => {
  await session(page);
  await page.route("**/api/chat/send", (route) => route.fulfill({ json: { conversation_id: 30, response: "Saved successfully" } }));
  await page.route("**/api/conversations", (route) => route.fulfill({ status: 503, json: { detail: "Unavailable" } }));
  await page.getByRole("textbox", { name: "Message", exact: true }).fill("Hello");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Saved successfully", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Your reply was saved");
});

test("invalidates an expired session and clears private history", async ({ page }) => {
  await session(page);
  await page.route("**/api/conversations/10", (route) => route.fulfill({ status: 401, json: { detail: "Invalid or expired token" } }));
  await page.getByRole("button", { name: "First conversation" }).click();
  await expect(page.getByText("Guest User", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "First conversation" })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("chatops_token"))).toBeNull();
});

test("mobile navigation can be opened, closed with Escape, and used to sign in", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Toggle navigation" });
  await expect(page.getByRole("link", { name: "Login", exact: true })).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "Login", exact: true })).toBeVisible();
  await page.screenshot({ path: "test-results/mobile-workspace.png" });
  await page.keyboard.press("Escape");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await page.getByRole("link", { name: "Login", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("login reports network failures and allows another attempt", async ({ page }) => {
  await page.route("**/api/auth/login", (route) => route.abort("failed"));
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email", exact: true }).fill("test@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Unable to reach ChatOps" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeEnabled();
});

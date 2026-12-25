import { expect, test, type Page } from "@playwright/test";

const account = { id: 1, name: "Test User", email: "test@example.invalid", role: "USER" };
const conversations = [{ id: 10, title: "First conversation" }, { id: 20, title: "Second conversation" }];
const message = (page: Page) => page.getByRole("textbox", { name: "Message", exact: true });
const sse = (events: object[]) => events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("") + "data: [DONE]\n\n";
const reply = (text: string, id = 30, userId = 101, assistantId = 102) => sse([{ type: "delta", delta: text }, { type: "completed", conversation_id: id, user_message_id: userId, message_id: assistantId, response: text }]);
async function nav(page: Page) {
  const open = page.getByRole("button", { name: "Open sidebar" });
  if ((page.viewportSize()?.width ?? 1280) <= 900) {
    if (await open.isVisible()) await open.click();
  } else {
    await expect(page.locator(".workspace-app")).toHaveClass(/sidebar-open/);
  }
}
async function session(page: Page) {
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  await page.route("**/api/auth/me", (route) => route.fulfill({ json: account }));
  await page.route("**/api/conversations", (route) => route.fulfill({ json: conversations }));
  await page.route("**/api/rag/documents?*", (route) => route.fulfill({ json: [] }));
  await page.goto("/");
  await expect(message(page)).toBeEnabled();
  await nav(page);
  await expect(page.getByText("Test User", { exact: true })).toBeVisible();
}

test("public workspace matches the reference navigation with separate auth routes", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.setViewportSize({ width: 1920, height: 966 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Make anything happen" })).toBeVisible();
  await expect(page.locator(".announcement")).toBeVisible();
  await expect(page.locator(".bottom-grid")).toBeVisible();
  await expect(page.getByRole("button", { name: /Make a game/ })).toBeVisible();
  await page.screenshot({ path: "test-results/desktop-workspace.png" });
  await page.getByRole("button", { name: "View more" }).click();
  await expect(page.getByRole("button", { name: /Analyze data/ })).toBeVisible();
  await page.getByRole("button", { name: "View less" }).click();
  await page.getByRole("button", { name: "Dismiss announcement" }).click();
  await expect(page.locator(".announcement")).toHaveCount(0);
  await page.getByRole("button", { name: /Make a game/ }).click();
  await expect(message(page)).toHaveValue("Make a playable browser game with keyboard controls and a high score tracker.");
  await message(page).clear();
  await message(page).fill("Hello"); await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".workspace-notice")).toContainText("Sign in to send messages");
  await page.getByRole("navigation", { name: "Account" }).getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Log In or Create Account" })).toBeVisible();
  await page.getByRole("button", { name: "Register", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await page.locator("#auth-dialog").getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Log In or Create Account" })).toBeVisible();
  await page.getByRole("button", { name: "Close modal", exact: true }).click();
  expect(pageErrors).toEqual([]);
});

test("saved conversations load and new chat clears their messages", async ({ page }) => {
  await session(page);
  await page.route("**/api/conversations/10", (route) => route.fulfill({ json: { ...conversations[0], messages: [{ id: 1, role: "user", content: "Saved question" }, { id: 2, role: "assistant", content: "Saved answer" }] } }));
  await page.getByRole("button", { name: "First conversation", exact: true }).click();
  await expect(page.getByText("Saved answer", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New chat" }).click();
  await expect(page.getByText("Saved answer", { exact: true })).toHaveCount(0);
});

test("global search filters conversations and opens the selected chat", async ({ page }) => {
  await session(page);
  await page.route("**/api/conversations/20", (route) => route.fulfill({ json: { ...conversations[1], messages: [{ id: 2, role: "assistant", content: "Second answer" }] } }));
  await page.getByRole("button", { name: "Search chats" }).click();
  const search = page.getByRole("textbox", { name: "Search chats" });
  await expect(search).toBeFocused();
  await search.fill("second");
  await expect(page.getByRole("option", { name: "Second conversation" })).toBeVisible();
  await expect(page.getByRole("option", { name: "First conversation" })).toHaveCount(0);
  await search.press("Enter");
  await expect(search).not.toBeVisible();
  await expect(page.getByText("Second answer", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(search).toBeVisible();
  await page.getByRole("button", { name: "Close search" }).click();
  await expect(search).not.toBeVisible();
});

test("stale history responses cannot replace a newer selection", async ({ page }) => {
  await session(page);
  let release!: () => void; const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/conversations/10", async (route) => { await pending; await route.fulfill({ json: { messages: [{ id: 1, role: "assistant", content: "Stale answer" }] } }); });
  await page.route("**/api/conversations/20", (route) => route.fulfill({ json: { messages: [{ id: 2, role: "assistant", content: "Current answer" }] } }));
  const requested = page.waitForRequest("**/api/conversations/10");
  await page.getByRole("button", { name: "First conversation", exact: true }).click(); await requested;
  await page.getByRole("button", { name: "Second conversation", exact: true }).click();
  await expect(page.getByText("Current answer", { exact: true })).toBeVisible(); release();
  await expect(page.getByText("Stale answer", { exact: true })).toHaveCount(0);
});

test("streaming guards duplicate submissions, preserves follow-up context and renders Markdown", async ({ page }) => {
  await session(page);
  let sends = 0, release!: () => void; const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/chat/stream", async (route) => {
    sends++;
    const body = route.request().postDataJSON();
    expect(body.mode).toBe("DeepThink"); expect(body.web_tools).toBe(false);
    if (sends === 1) { expect(body.message).toBe("Hello"); await pending; }
    else { expect(body.conversation_id).toBe(30); expect(body.message).toBe("Follow up"); }
    await route.fulfill({ contentType: "text/event-stream", body: reply("**A saved reply**", 30, 100 + sends * 2, 101 + sends * 2) });
  });
  await page.route("**/api/conversations", (route) => route.fulfill({ json: [{ id: 30, title: "Hello" }, ...conversations] }));
  await message(page).fill("Hello"); await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("button", { name: "New chat" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Stop generating" })).toBeVisible();
  await message(page).evaluate((element: HTMLTextAreaElement) => element.form?.requestSubmit()); release();
  await expect(page.locator(".markdown strong")).toHaveText("A saved reply");
  await expect(message(page)).toBeEnabled(); expect(sends).toBe(1);
  await message(page).fill("Follow up"); await message(page).press("Enter");
  await expect(page.locator(".markdown strong")).toHaveCount(2);
});

test("network errors preserve the draft and never invent an assistant response", async ({ page }) => {
  await session(page); await page.route("**/api/chat/stream", (route) => route.abort("failed"));
  await message(page).fill("Keep my question"); await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.locator(".workspace-notice")).toContainText("Unable to reach ChatOps");
  await expect(message(page)).toHaveValue("Keep my question"); await expect(page.locator("article.assistant")).toHaveCount(0);
});

test("sign-out cancels a pending reply and clears private workspace state", async ({ page }) => {
  await session(page);
  let release!: () => void; const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/chat/stream", async (route) => { await pending; await route.fulfill({ contentType: "text/event-stream", body: reply("Private late answer") }); });
  await message(page).fill("Private question"); await page.getByRole("button", { name: "Send", exact: true }).click();
  await page.locator(".account-menu > summary").click(); await page.getByRole("button", { name: "Sign out", exact: true }).click(); release();
  await expect(page.getByText("Unlock more with ChatOps", { exact: true })).toBeVisible();
  await expect(page.getByText("Private late answer")).toHaveCount(0); await expect(page.getByText("Private question", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("chatops_token"))).toBeNull();
});

test("a restored session stays signed in while /api/auth/me is pending", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/auth/me", async (route) => { await gate; await route.fulfill({ json: account }); });
  await page.route("**/api/conversations", (route) => route.fulfill({ json: conversations }));
  await page.route("**/api/rag/documents?*", (route) => route.fulfill({ json: [] }));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("navigation", { name: "Account" })).toHaveCount(0);
  release();
  await expect(page.getByText("Test User", { exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Account" })).toHaveCount(0);
  await expect(message(page)).toBeEnabled();
});

test("a transient session-check failure keeps the token and can be retried", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  let attempts = 0;
  await page.route("**/api/auth/me", async (route) => {
    attempts += 1;
    if (attempts === 1) await route.fulfill({ status: 503, json: { detail: "Session service unavailable" } });
    else await route.fulfill({ json: account });
  });
  await page.route("**/api/conversations", (route) => route.fulfill({ json: conversations }));
  await page.route("**/api/rag/documents?*", (route) => route.fulfill({ json: [] }));
  await page.goto("/");
  await expect(page.locator(".workspace-notice")).toContainText("Session service unavailable");
  await expect(page).toHaveURL(/\/$/);
  expect(await page.evaluate(() => localStorage.getItem("chatops_token"))).toBe("test-session");
  await expect(page.getByRole("navigation", { name: "Account" })).toHaveCount(0);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.getByText("Test User", { exact: true })).toBeVisible();
});

test("a 401 from the session check clears the session", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 401, json: { detail: "Invalid or expired token" } }));
  await page.route("**/api/rag/documents?*", (route) => route.fulfill({ json: [] }));
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?next=%2F$/);
  await expect(page.locator(".workspace-notice")).toContainText("Your session expired");
  expect(await page.evaluate(() => localStorage.getItem("chatops_token"))).toBeNull();
  await expect(page.getByRole("navigation", { name: "Account" }).getByRole("button", { name: "Log in", exact: true })).toBeVisible();
});

test("expired sessions clear saved history", async ({ page }) => {
  await session(page); await page.route("**/api/conversations/10", (route) => route.fulfill({ status: 401, json: { detail: "Invalid or expired token" } }));
  await page.getByRole("button", { name: "First conversation", exact: true }).click();
  await expect(page.getByText("Unlock more with ChatOps", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "First conversation", exact: true })).toHaveCount(0);
});

test("pins, project creation and assignment behave like the reference workspace", async ({ page }) => {
  await session(page);
  await page.getByRole("button", { name: "First conversation", exact: true }).hover();
  await page.getByLabel("Actions for First conversation", { exact: true }).click();
  await page
    .getByRole("menu", { name: "Actions for First conversation" })
    .getByRole("button", { name: /^Pin\b/ })
    .click();
  await expect(page.locator(".sidebar-lists > details").first().getByRole("button", { name: "First conversation", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").fill("Research project");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page.locator("summary").filter({ hasText: "Research project" })).toBeVisible();
  await page.reload(); await nav(page);
  await expect(page.locator("summary").filter({ hasText: "Research project" })).toBeVisible();
});

test("plugins show actual account configuration and a searchable card list", async ({ page }) => {
  await session(page);
  await page.route("**/api/integrations/google/status", (route) => route.fulfill({ json: { configured: true, connected: false, email: null } }));
  await page.route("**/api/integrations/capabilities", (route) => route.fulfill({ json: { tavily: true, tmdb: true, duffel: true } }));
  await page.getByRole("button", { name: "Plugins", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Plugins", exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Search plugins" }).fill("Gmail");
  await expect(page.getByRole("button", { name: "Connect Gmail" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect Google Drive" })).toHaveCount(0);
  await page.getByRole("button", { name: "Back to Chat" }).click(); await expect(message(page)).toBeVisible();
});

test("appearance setting switches the workspace theme without changing profile data", async ({ page }) => {
  await session(page);
  await page.locator(".account-menu > summary").click();
  await page.getByRole("button", { name: "Account & Profile Settings" }).click();
  await page.getByRole("radio", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Close Account & Profile Settings" }).click();
});

test("mobile drawer closes with Escape and the voice overlay exposes real controls", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto("/");
  await page.screenshot({ path: "test-results/mobile-workspace.png" });
  await nav(page);
  await expect(page.locator(".workspace-sidebar")).toBeVisible();
  await page.keyboard.press("Escape"); await expect(page.getByRole("button", { name: "Open sidebar" })).toBeVisible();
  await page.getByRole("button", { name: "Use voice mode", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible(); await expect(page.getByRole("button", { name: "Start conversation" })).toBeVisible();
  await page.getByRole("button", { name: "Start conversation" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Sign in" })).toBeVisible();
  await page.keyboard.press("Escape"); await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("auth modal validates email and toggles password visibility in register mode", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("navigation", { name: "Account" }).getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  await expect(page.locator("#auth-dialog").getByRole("alert")).toContainText("valid email");
  await page.getByRole("button", { name: "Register", exact: true }).click();
  const password = page.getByPlaceholder("Create password");
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
});

test("refreshing Settings keeps the URL, session, and settings open without a login flash", async ({ page }) => {
  let holdMe = false;
  let release = () => {};
  let gate: Promise<void> = Promise.resolve();
  let meCalls = 0;
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  await page.route("**/api/auth/me", async (route) => {
    meCalls += 1;
    if (holdMe) await gate;
    await route.fulfill({ json: account });
  });
  await page.route("**/api/conversations", (route) => route.fulfill({ json: conversations }));
  await page.route("**/api/rag/documents?*", (route) => route.fulfill({ json: [] }));

  await page.goto("/");
  await expect(message(page)).toBeEnabled();
  await nav(page);
  await page.locator(".account-menu > summary").click();
  await page.getByRole("button", { name: "Account & Profile Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.locator(".settings-shell-modal")).toBeVisible();

  holdMe = true;
  gate = new Promise<void>((resolve) => { release = resolve; });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.locator(".workspace-loader")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Account" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("chatops_token"))).toBe("test-session");
  await expect.poll(() => meCalls).toBe(2);
  const callsBeforeRelease = meCalls;
  expect(callsBeforeRelease).toBe(2);

  release();
  await expect(page.locator(".settings-shell-modal")).toBeVisible();
  await expect(page.locator(".workspace-sidebar").getByText("Test User", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/settings$/);
  expect(meCalls).toBe(callsBeforeRelease);
});

test("refreshing /chat/<id> keeps that conversation open and signed in", async ({ page }) => {
  let holdMe = false;
  let release = () => {};
  let gate: Promise<void> = Promise.resolve();
  let meCalls = 0;
  await page.addInitScript(() => localStorage.setItem("chatops_token", "test-session"));
  await page.route("**/api/auth/me", async (route) => {
    meCalls += 1;
    if (holdMe) await gate;
    await route.fulfill({ json: account });
  });
  await page.route("**/api/conversations", (route) => route.fulfill({ json: conversations }));
  await page.route("**/api/rag/documents?*", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/conversations/10", (route) => route.fulfill({
    json: {
      ...conversations[0],
      messages: [
        { id: 1, role: "user", content: "Saved question" },
        { id: 2, role: "assistant", content: "Saved answer" },
      ],
    },
  }));

  await page.goto("/");
  await expect(message(page)).toBeEnabled();
  await nav(page);
  await page.getByRole("button", { name: "First conversation", exact: true }).click();
  await expect(page).toHaveURL(/\/chat\/10$/);
  await expect(page.getByText("Saved answer", { exact: true })).toBeVisible();
  expect(meCalls).toBe(1);

  holdMe = true;
  gate = new Promise<void>((resolve) => { release = resolve; });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/chat\/10$/);
  await expect(page.locator(".workspace-loader")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Account" })).toHaveCount(0);
  await expect(page.getByText("Saved answer", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("chatops_token"))).toBe("test-session");
  await expect.poll(() => meCalls).toBe(2);
  const callsBeforeRelease = meCalls;
  expect(callsBeforeRelease).toBe(2);

  release();
  await expect(page.getByText("Saved answer", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/chat\/10$/);
  await nav(page);
  await expect(page.getByText("Test User", { exact: true })).toBeVisible();
  expect(meCalls).toBe(callsBeforeRelease);
});

test("a confirmed 401 saves the intended URL and returns to it after login", async ({ page }) => {
  let valid = false;
  let meCalls = 0;
  await page.addInitScript(() => {
    if (!localStorage.getItem("chatops_token")) {
      localStorage.setItem("chatops_token", "expired-token");
    }
  });
  await page.route("**/api/auth/me", async (route) => {
    meCalls += 1;
    if (!valid) await route.fulfill({ status: 401, json: { detail: "Invalid or expired token" } });
    else await route.fulfill({ json: account });
  });
  await page.route("**/api/auth/login", async (route) => {
    valid = true;
    await route.fulfill({
      json: { access_token: "fresh-token", token_type: "bearer", user: account },
    });
  });
  await page.route("**/api/conversations", (route) => route.fulfill({ json: conversations }));
  await page.route("**/api/rag/documents?*", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/conversations/10", (route) => route.fulfill({
    json: {
      ...conversations[0],
      messages: [{ id: 2, role: "assistant", content: "Returned to saved chat" }],
    },
  }));

  await page.goto("/chat/10?keep=1");
  await expect(page).toHaveURL(/\/login\?next=%2Fchat%2F10%3Fkeep%3D1$/);
  expect(meCalls).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem("chatops_token"))).toBeNull();
  await expect(page.locator("#auth-dialog")).toBeVisible();

  await page.getByLabel("Your email", { exact: true }).fill(account.email);
  await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  await page.getByPlaceholder("Password").fill("TestPass123!");
  await page.locator("#auth-dialog").getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page).toHaveURL(/\/chat\/10\?keep=1$/);
  await expect(page.getByText("Returned to saved chat", { exact: true })).toBeVisible();
  await expect(page.locator(".workspace-sidebar").getByText("Test User", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("chatops_token"))).toBe("fresh-token");
});

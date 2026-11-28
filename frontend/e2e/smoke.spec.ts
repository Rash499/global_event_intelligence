import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const api = "http://127.0.0.1:8000";

test("login, map loads, alerts view is accessible", async ({ page, request }) => {
  const seed = await request.post(`${api}/api/events/seed`, { data: { confirm: true } });
  expect(seed.ok()).toBeTruthy();
  // example.com, not example.test: the API validates emails with
  // Pydantic EmailStr, which rejects special-use TLDs such as .test.
  const email = `e2e-${Date.now()}@example.com`;
  const register = await request.post(`${api}/api/auth/register`, {
    data: { display_name: "E2E Observer", email, password: "local-demo-password" },
  });
  expect(register.ok()).toBeTruthy();
  const login = await request.post(`${api}/api/auth/login`, {
    data: { email, password: "local-demo-password" },
  });
  expect(login.ok()).toBeTruthy();
  const session = await login.json();

  await page.addInitScript((token) => {
    window.localStorage.setItem("gei.auth.access_token", token);
  }, session.access_token);
  await page.goto("/");
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await expect(navigation.getByRole("button", { name: /Overview/ })).toBeVisible();
  await navigation.getByRole("button", { name: /Map/ }).click();
  await expect(page.getByText("Spatial convergence", { exact: true })).toBeVisible();
  // Map layers live in the floating toolbar's "More" popover.
  await page.getByRole("button", { name: /More/ }).click();
  await expect(page.getByText(/Map layers/).first()).toBeVisible();

  await navigation.getByRole("button", { name: /Alerts/ }).click();
  await expect(page.getByRole("heading", { name: /Alerts & anomalies/ })).toBeVisible();
  await expect(page.getByText("Alert sensitivity", { exact: true })).toBeVisible();

  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = accessibility.violations.filter((violation) => ["critical", "serious"].includes(violation.impact || ""));
  expect(serious, JSON.stringify(serious.map(({ id, description, nodes }) => ({ id, description, count: nodes.length })))).toEqual([]);
});

async function loginAndOpen(page, request) {
  // Best-effort: the first test asserts seeding works; repeat calls
  // may be rejected once demo rows exist, which is fine here.
  await request.post(`${api}/api/events/seed`, { data: { confirm: true } });
  const email = `e2e-layout-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
  const register = await request.post(`${api}/api/auth/register`, {
    data: { display_name: "E2E Layout", email, password: "local-demo-password" },
  });
  expect(register.ok()).toBeTruthy();
  const login = await request.post(`${api}/api/auth/login`, {
    data: { email, password: "local-demo-password" },
  });
  expect(login.ok()).toBeTruthy();
  const session = await login.json();
  await page.addInitScript((token) => {
    window.localStorage.setItem("gei.auth.access_token", token);
  }, session.access_token);
  await page.goto("/");
}

test("countries navigation opens the countries page (not overview)", async ({ page, request }) => {
  await loginAndOpen(page, request);
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await navigation.getByRole("button", { name: /Countries/ }).click();
  await expect(page.getByRole("heading", { name: "Country indicators" })).toBeVisible();
});

test("map dominates the workspace and expands when the panel collapses", async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await loginAndOpen(page, request);

  const canvas = page.locator(".ws-map-canvas");
  await expect(canvas).toBeVisible();
  const viewport = page.viewportSize();
  const withPanel = await canvas.boundingBox();
  expect(withPanel).not.toBeNull();
  // The map is the dominant element: most of the width and height.
  expect(withPanel.width).toBeGreaterThan(viewport.width * 0.55);
  expect(withPanel.height).toBeGreaterThan(viewport.height * 0.45);

  await page.getByRole("button", { name: "Collapse intelligence panel" }).click();
  await expect(page.getByRole("button", { name: "Intelligence", exact: true })).toBeVisible();
  const collapsed = await canvas.boundingBox();
  expect(collapsed.width).toBeGreaterThan(withPanel.width + 200);
});

test("mobile: selecting an event opens a bottom sheet, not a top panel", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAndOpen(page, request);

  const canvas = page.locator(".ws-map-canvas");
  await expect(canvas).toBeVisible();

  // Widen the window so seeded demo events are in range, then expand
  // the (default-collapsed) events drawer and pick an event.
  await page.getByRole("button", { name: /Advanced filters/ }).click();
  await page.getByLabel(/Window \(days\)/).fill("90");
  await page.getByRole("button", { name: /Events in this view/ }).click();
  const firstEvent = page.locator(".ws-view-list li button").first();
  await expect(firstEvent).toBeVisible();
  await firstEvent.click();

  const sheet = page.locator(".ws-map-aside.is-sheet");
  await expect(sheet).toBeVisible();
  // getBoundingClientRect (true viewport coordinates for a fixed
  // element), not boundingBox(): Playwright's own click scrolls the
  // document, which offsets boundingBox for fixed elements.
  const rect = await sheet.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    // Which ancestor creates the containing block for a fixed element?
    const chain = [];
    let node = el.parentElement;
    while (node) {
      const s = getComputedStyle(node);
      const flags = [
        s.transform !== "none" && `transform=${s.transform}`,
        s.filter !== "none" && `filter=${s.filter}`,
        s.backdropFilter !== "none" && "backdropFilter",
        s.willChange && s.willChange !== "auto" && `willChange=${s.willChange}`,
        s.contain !== "none" && `contain=${s.contain}`,
      ].filter(Boolean);
      chain.push(`${node.tagName}.${node.className}${node.id ? "#" + node.id : ""}${flags.length ? " [" + flags.join(" ") + "]" : ""} rectTop=${node.getBoundingClientRect().top} scrollTop=${node.scrollTop}`);
      node = node.parentElement;
    }
    return { top: r.top, bottom: r.bottom, height: r.height, position: cs.position, bodyScroll: document.body.scrollTop, docScroll: document.documentElement.scrollTop, chain };
  });
  expect(rect.position, `sheet rect=${JSON.stringify(rect)}`).toBe("fixed");
  // Bottom sheet: anchored to the bottom of the viewport, not the top.
  expect(Math.abs(rect.bottom - 844), `sheet rect=${JSON.stringify(rect)}`).toBeLessThan(24);
  expect(rect.top).toBeGreaterThan(200);
  expect(rect.height).toBeLessThan(844 * 0.75);
});

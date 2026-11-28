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

test("country intelligence: clicking a country renders its detail; switching works", async ({ page, request }) => {
  await loginAndOpen(page, request);
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await navigation.getByRole("button", { name: /Countries/ }).click();
  await expect(page.getByRole("heading", { name: "Country indicators" })).toBeVisible();

  // Seeded demo data includes Japan. This click used to blank the app.
  await page.getByRole("button", { name: /Japan/ }).click();
  await expect(page.getByRole("heading", { name: "Japan" })).toBeVisible();
  await expect(page.getByText("Severity distribution")).toBeVisible();

  // Switching countries replaces the detail - no blank, no stale Japan.
  await page.getByRole("button", { name: /United Kingdom/ }).click();
  await expect(page.getByRole("heading", { name: "United Kingdom" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Japan" })).toHaveCount(0);
});

test("geoint workspace scrolls when content exceeds the viewport", async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 560 });
  await loginAndOpen(page, request);

  // The workspace view itself is the page-level scroll region.
  const viewOverflow = await page.locator(".ws-map-view").evaluate((el) => getComputedStyle(el).overflowY);
  expect(viewOverflow).toBe("auto");
  await expect(page.locator(".ws-map-canvas")).toBeVisible();
  const drawerHead = page.getByRole("button", { name: /Events in this view/ });
  await expect(drawerHead).toBeVisible();

  // Scroll the workspace so the drawer below the map becomes
  // reachable (it used to be clipped behind overflow: hidden
  // ancestors with no scroll region anywhere). Playwright scrolls
  // the nearest scrollable ancestor and waits out layout shifts.
  await drawerHead.scrollIntoViewIfNeeded();
  const box = await drawerHead.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  });
  expect(box.bottom).toBeLessThanOrEqual(560 + 1);
  expect(box.top).toBeGreaterThanOrEqual(52); // never behind the shell header

  // The intelligence panel keeps its own independent scroll.
  const aside = page.locator(".ws-map-aside");
  if ((await aside.count()) > 0) {
    const panelScrollable = await aside.evaluate(
      (el) => getComputedStyle(el).overflowY === "auto" || getComputedStyle(el).overflowY === "scroll"
    );
    expect(panelScrollable).toBeTruthy();
  }
});

test("mobile: intelligence panel starts collapsed so the map is visible first", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAndOpen(page, request);

  await expect(page.locator(".ws-map-canvas")).toBeVisible();
  // Nothing selected yet: no panel over the map, just the reopen button.
  await expect(page.locator(".ws-map-aside")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Intelligence", exact: true })).toBeVisible();
});

test("responsive sweep: no horizontal overflow and the map stays usable", async ({ page, request }) => {
  const viewports = [
    { width: 1920, height: 1080 },
    { width: 1600, height: 900 },
    { width: 1440, height: 900 },
    { width: 1366, height: 768 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 430, height: 932 },
    { width: 390, height: 844 },
    { width: 375, height: 812 },
  ];
  await loginAndOpen(page, request);
  for (const size of viewports) {
    await page.setViewportSize(size);
    const canvas = page.locator(".ws-map-canvas");
    await expect(canvas, `canvas visible at ${size.width}x${size.height}`).toBeVisible();
    const overflow = await page.evaluate(() => {
      const view = document.querySelector(".ws-map-view");
      const viewRect = view?.getBoundingClientRect();
      // Name the widest offending descendant so failures are actionable.
      let worst = null;
      if (view && viewRect) {
        view.querySelectorAll("*").forEach((el) => {
          const r = el.getBoundingClientRect();
          if (r.right > viewRect.right + 1 && (!worst || r.right > worst.right)) {
            worst = {
              cls: String(el.className).slice(0, 70),
              overBy: Math.round(r.right - viewRect.right),
              width: Math.round(r.width),
            };
          }
        });
      }
      return {
        body: document.body.scrollWidth - window.innerWidth,
        view: view ? view.scrollWidth - view.clientWidth : 0,
        worst,
      };
    });
    expect(overflow.body, `body overflow at ${size.width}x${size.height}`).toBeLessThanOrEqual(1);
    expect(overflow.view, `workspace overflow at ${size.width}x${size.height}: ${JSON.stringify(overflow.worst)}`).toBeLessThanOrEqual(1);
    const box = await canvas.boundingBox();
    expect(box.width, `map width at ${size.width}x${size.height}`).toBeGreaterThan(size.width * 0.4);
    expect(box.height, `map height at ${size.width}x${size.height}`).toBeGreaterThan(240);
  }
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
  // getBoundingClientRect: true viewport coordinates for a fixed
  // element (boundingBox() is offset by the shell's document scroll).
  const rect = await sheet.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, height: r.height, position: getComputedStyle(el).position };
  });
  expect(rect.position, `sheet rect=${JSON.stringify(rect)}`).toBe("fixed");
  // Bottom sheet: anchored to the bottom of the viewport, not the top.
  expect(Math.abs(rect.bottom - 844), `sheet rect=${JSON.stringify(rect)}`).toBeLessThan(24);
  expect(rect.top).toBeGreaterThan(200);
  expect(rect.height).toBeLessThan(844 * 0.75);
});

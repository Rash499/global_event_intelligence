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
  // Both standalone overview pages should be directly discoverable in the rail.
  await expect(navigation.getByRole("button", { name: /Global Map/ })).toBeVisible();
  await expect(navigation.getByRole("button", { name: /Events/ })).toBeVisible();
  await expect(navigation.getByRole("button", { name: /Countries/ })).toBeVisible();
  await expect(navigation.getByRole("button", { name: /Providers/ })).toBeVisible();
  await expect(navigation.getByRole("button", { name: /^Overview$/ })).toBeVisible();
  await expect(navigation.getByRole("button", { name: "Analytics Overview" })).toBeVisible();
  await navigation.getByRole("button", { name: "Analytics Overview" }).click();
  await expect(page.getByRole("heading", { name: /Analytics Overview/ })).toBeVisible();
  await navigation.getByRole("button", { name: /Map/ }).click();
  await expect(page.getByText("Spatial convergence", { exact: true })).toBeVisible();
  // Map layers live in the floating toolbar's "More" popover.
  await page.getByRole("button", { name: /More/ }).click();
  await expect(page.getByText(/Map layers/).first()).toBeVisible();

  await navigation.getByRole("button", { name: /Alerts/ }).click();
  await expect(page.getByRole("heading", { name: /Alerts & anomalies/ })).toBeVisible();
  await expect(page.getByText("Alert sensitivity", { exact: true })).toBeVisible();

  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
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

test("geoint workspace: mouse wheel over the map scrolls the page", async ({ page, request }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1366, height: 560 });
  await loginAndOpen(page, request);

  // The GEOINT workspace is an ordinary vertically scrolling page whose
  // scroll region is the shell main column.
  const main = page.locator(".app-main");
  await expect(page.locator(".ws-map-canvas")).toBeVisible();
  const scrollable = await main.evaluate(
    (el) => getComputedStyle(el).overflowY === "auto" || getComputedStyle(el).overflowY === "scroll"
  );
  expect(scrollable).toBeTruthy();

  // The replay/timeline "play line" is gone from under the map.
  await expect(page.locator(".ws-timeline-bar")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Back to live/ })).toHaveCount(0);

  // Wheel downward with the cursor OVER the map canvas: the page must
  // scroll (the globe must not trap the wheel).
  const canvas = page.locator(".ws-map-canvas");
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const mainTop = () => main.evaluate((el) => el.scrollTop);
  const before = await mainTop();
  await page.mouse.move(box.x + box.width / 2, Math.min(box.y + box.height / 2, 540));
  // Wheel downward over the canvas. Note the expected magnitude: the
  // canvas is viewport-sized by design, so the page's total scroll
  // range here is only a few hundred pixels - a firm, sustained
  // movement (not thousands of pixels) is what proves the wheel is
  // not trapped by the globe. Chromium also applies each discrete
  // wheel event in small increments, hence repeated wheels + a
  // patient poll instead of hammering evaluate().
  for (let i = 0; i < 8; i += 1) await page.mouse.wheel(0, 300);
  await expect
    .poll(mainTop, { timeout: 20_000, intervals: [500, 1000, 2000] })
    .toBeGreaterThan(before + 120);

  // Content below the map (the events drawer head) entered the
  // viewport by ordinary wheel scrolling.
  const drawerTop = await page
    .getByRole("button", { name: /Events in this view/ })
    .evaluate((el) => el.getBoundingClientRect().top);
  expect(drawerTop).toBeLessThan(560);

  // And scrolling back up works over the canvas too.
  for (let i = 0; i < 8; i += 1) await page.mouse.wheel(0, -300);
  await expect
    .poll(mainTop, { timeout: 20_000, intervals: [500, 1000, 2000] })
    .toBeLessThan(80);

  // The intelligence panel keeps its own independent scroll.
  const aside = page.locator(".ws-map-aside");
  if ((await aside.count()) > 0) {
    const panelScrollable = await aside.evaluate(
      (el) => getComputedStyle(el).overflowY === "auto" || getComputedStyle(el).overflowY === "scroll"
    );
    expect(panelScrollable).toBeTruthy();
  }
});

test("geoint workspace: clicking an event shows full details with sources", async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await loginAndOpen(page, request);

  await expect(page.locator(".ws-map-canvas")).toBeVisible();
  // Widen the window so seeded demo events are in range, then open the
  // events drawer and pick one, like a user would from the list.
  await page.getByRole("button", { name: /Advanced filters/ }).click();
  await page.getByLabel(/Window \(days\)/).fill("90");
  const drawerHead = page.getByRole("button", { name: /Events in this view/ });
  await drawerHead.scrollIntoViewIfNeeded();
  await drawerHead.click();
  const firstEvent = page.locator(".ws-view-list li button").first();
  await expect(firstEvent).toBeVisible();
  await firstEvent.click();

  // The intelligence panel switches to the selected event with its
  // score metrics and (from the detail endpoint) sources / summary.
  await expect(page.getByRole("button", { name: /Back to global situation/ })).toBeVisible();
  await expect(page.getByText("Priority (ranking)")).toBeVisible();
  const aside = page.locator(".ws-map-aside");
  await expect(aside).toBeVisible();
  const detail = await aside.evaluate((el) => el.textContent || "");
  expect(detail).toMatch(/Summary|Sources|No source articles|source list/i);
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
  // Nine resizes plus nine lazy chart chunks in a 60s budget that already
  // ran out once at 375x812 with the same SHA passing on another runner.
  // This test measures the map at each width; it does not test how fast
  // that surface hydrates.
  test.setTimeout(150_000);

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
    // Wrapped so a slow resize reports the offending viewport instead of
    // timing out somewhere inside boundingBox().
    const box = await canvas
      .boundingBox({ timeout: 15_000 })
      .catch(() => null);
    expect(box, `canvas box measurable at ${size.width}x${size.height}`).not.toBeNull();
    expect(box.width, `map width at ${size.width}x${size.height}`).toBeGreaterThan(size.width * 0.4);
    expect(box.height, `map height at ${size.width}x${size.height}`).toBeGreaterThan(240);
  }
});

test("dock: tabs are reachable and switch panels at desktop and tablet widths", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await loginAndOpen(page, request);

  const dock = page.getByRole("complementary", { name: /Intelligence dock/ });
  await expect(dock).toBeVisible();

  // Tab strip is a real tablist with the three panels the reorganization
  // consolidated: Summary (Overview), Events (the in-view list), Intel.
  const tablist = dock.getByRole("tablist");
  await expect(tablist).toBeVisible();
  const summary = dock.getByRole("tab", { name: /Summary/ });
  const events = dock.getByRole("tab", { name: /Events/ });
  const intel = dock.getByRole("tab", { name: /Intel/ });
  await expect(summary).toBeVisible();
  await expect(intel).toBeVisible();

  // Keyboard-operable: arrow keys move selection and the panel follows.
  // Tab order is Summary, Events, Intel, so ArrowLeft from Intel reaches
  // Events, and Home jumps to the first tab.
  await intel.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(events).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(summary).toHaveAttribute("aria-selected", "true");
  await expect(dock.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", await summary.getAttribute("id"));

  await intel.click();
  await expect(intel).toHaveAttribute("aria-selected", "true");

  // Tablet: the dock overlays rather than stacking below the canvas.
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(dock).toBeVisible();
  const style = await dock.evaluate((el) => getComputedStyle(el).position);
  expect(style).toBe("absolute");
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

test("realtime: live status, notifications, historical hold and return to live", async ({ page, request }) => {
  // Best-effort seed only: earlier scenarios in this suite already
  // seeded the shared e2e database, and the demo-seed route has a
  // small write budget, so a 429 here must not fail this scenario.
  await request.post(`${api}/api/events/seed`, { data: { confirm: true } });
  const email = `e2e-rt-${Date.now()}@example.com`;
  const register = await request.post(`${api}/api/auth/register`, {
    data: { display_name: "E2E Realtime", email, password: "local-demo-password" },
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

  // The header carries the shared real-time status. In CI the socket
  // connects to the local backend, so it should reach Live; anything
  // except a stuck "Connecting" proves the indicator is wired.
  const liveLabel = page.locator(".live-status-label");
  await expect(liveLabel).toBeVisible();
  await expect
    .poll(async () => liveLabel.textContent(), { timeout: 15000 })
    .not.toContain("Connecting");

  // Notification centre opens and renders its empty or seeded state.
  await page.getByRole("button", { name: /Notifications/ }).click();
  await expect(page.getByRole("region", { name: "Notifications" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Historical mode must hold live updates and label itself; Live resumes.
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await navigation.getByRole("button", { name: /Map/ }).click();
  await page.getByRole("button", { name: "Historical", exact: true }).click();
  await expect(page.getByText(/Historical view — live updates paused/)).toBeVisible();
  await page.getByRole("button", { name: "Return to live" }).click();
  await expect(page.getByText(/Live — the globe and feed update/)).toBeVisible();
});

test("historical explorer: filters, KPIs and results stay in sync", async ({ page, request }) => {
  await loginAndOpen(page, request);
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await navigation.getByRole("button", { name: /Historical Intelligence/ }).click();

  await expect(page.getByRole("heading", { name: "Historical Event Explorer" })).toBeVisible();
  // KPI strip and results render from the seeded record.
  await expect(page.getByText("matching events")).toBeVisible();
  await expect(page.getByRole("button", { name: "7D" })).toHaveAttribute("aria-pressed", "true");

  // Quick range switching keeps a single active preset.
  await page.getByRole("button", { name: "24H" }).click();
  await expect(page.getByRole("button", { name: "24H" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "7D" })).toHaveAttribute("aria-pressed", "false");

  // Custom range validation rejects an inverted range without applying it.
  await page.getByRole("button", { name: "Custom" }).click();
  await page.getByLabel("Start date").fill("2026-12-02");
  await page.getByLabel("End date").fill("2026-12-01");
  await page.getByRole("button", { name: "Apply range" }).click();
  await expect(page.getByRole("alert")).toContainText(/End date cannot be earlier/);

  // Search narrows the scope and the count line follows.
  await page.getByLabel("Search historical events").fill("zzzz-no-match");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("No events match this scope")).toBeVisible();
  await page.getByRole("button", { name: "Clear all filters" }).first().click();
  await expect(page.getByText("matching events")).toBeVisible();

  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const serious = accessibility.violations.filter((violation) => ["critical", "serious"].includes(violation.impact || ""));
  expect(serious, JSON.stringify(serious.map(({ id, description, nodes }) => ({ id, description, count: nodes.length })))).toEqual([]);
});

test("keyboard: skip link, command palette focus, and Escape restoration", async ({ page, request }) => {
  await loginAndOpen(page, request);
  // Wait for the authenticated shell (the session-restore interstitial
  // has no focusable content to Tab into).
  await expect(page.getByRole("navigation", { name: "Workspace" })).toBeVisible();

  // Skip link is the first Tab stop and lands focus in <main> (A11Y-03).
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.id))
    .toBe("main-content");

  // Command palette: Ctrl+K focuses the combobox, Tab stays inside,
  // arrows + Enter navigate, Escape closes and returns focus (A11Y-01).
  await page.keyboard.press("Control+k");
  const combobox = page.getByRole("combobox", { name: "Search query" });
  await expect(combobox).toBeVisible();
  await expect(combobox).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(combobox).toBeFocused();
  await page.keyboard.type("events");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Search and commands" })).toHaveCount(0);
});

test("responsive sweep includes the 320px floor with no horizontal overflow", async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await loginAndOpen(page, request);
  const overflow = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    win: window.innerWidth,
  }));
  expect(overflow.doc).toBeLessThanOrEqual(overflow.win);
  // Mobile navigation still opens and names its state.
  const burger = page.getByRole("button", { name: "Sections" });
  await burger.click();
  await expect(burger).toHaveAttribute("aria-expanded", "true");
});

test("analyse: secondary tabs reach the Analytics Overview and drill-downs work", async ({ page, request }) => {
  await loginAndOpen(page, request);
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await navigation.getByRole("button", { name: /Countries/ }).click();
  await expect(page.getByRole("heading", { name: "Country indicators" })).toBeVisible();
  // The address bar names the current page, and back/forward follow it.
  await expect(page).toHaveURL(/#\/countries$/);

  const tabs = page.getByRole("navigation", { name: "Analyse sections" });
  await tabs.getByRole("button", { name: /Overview/ }).click();
  await expect(page.getByRole("heading", { name: "Analytics Overview" })).toBeVisible();
  await expect(page).toHaveURL(/#\/analytics$/);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Country indicators" })).toBeVisible();
  await expect(page).toHaveURL(/#\/countries$/);
  await tabs.getByRole("button", { name: /Overview/ }).click();
  await expect(page.getByRole("heading", { name: "Analytics Overview" })).toBeVisible();
  await expect(page.getByText("Reported events", { exact: true })).toBeVisible();
  await expect(page.getByText("Severity distribution")).toBeVisible();

  // Period switch keeps one synchronized scope.
  await page.getByRole("button", { name: "24H" }).click();
  await expect(page.getByRole("button", { name: "24H" })).toHaveAttribute("aria-pressed", "true");

  // Drill into the record-level explorer from the overview.
  await page.getByRole("button", { name: /Explore the underlying records/ }).click();
  await expect(page.getByRole("heading", { name: "Historical Event Explorer" })).toBeVisible();
});

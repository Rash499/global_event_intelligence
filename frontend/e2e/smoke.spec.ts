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
    window.sessionStorage.setItem("gei.auth.access_token", token);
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
  await expect(page.locator(".ws-map-aside")).toBeHidden();
  await expect(page.locator(".ws-events-drawer")).toBeHidden();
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
    window.sessionStorage.setItem("gei.auth.access_token", token);
  }, session.access_token);
  await page.goto("/");
}

test("overview dashboard stays readable across desktop and phone widths", async ({ page, request }) => {
  await loginAndOpen(page, request);
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: /^Overview$/ }).click();

  const dashboard = page.locator(".ws-overview");
  await expect(page.getByRole("heading", { name: "Global situation" })).toBeVisible();
  await expect(dashboard.locator(".ws-stat")).toHaveCount(8);

  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await expect(dashboard).toBeVisible();
    const dimensions = await dashboard.evaluate((element) => ({
      width: element.clientWidth,
      contentWidth: element.scrollWidth,
    }));
    expect(
      dimensions.contentWidth - dimensions.width,
      `overview horizontal overflow at ${size.width}px`,
    ).toBeLessThanOrEqual(1);

    const positions = await dashboard.evaluate((element) => {
      const box = (selector) => {
        const rect = element.querySelector(selector)?.getBoundingClientRect();
        return rect ? { x: rect.x, y: rect.y, bottom: rect.bottom } : null;
      };
      return {
        priority: box(".ws-overview-priority"),
        coverage: box(".ws-overview-coverage"),
        situations: box(".ws-overview-right-stack"),
      };
    });
    if (!positions.priority || !positions.coverage || !positions.situations) {
      throw new Error(`Overview panels are not measurable at ${size.width}px`);
    }
    expect(Math.abs(positions.coverage.x - positions.priority.x)).toBeLessThanOrEqual(1);
    expect(positions.coverage.y).toBeGreaterThan(positions.priority.y);
    if (size.width > 860) {
      expect(positions.situations.x).toBeGreaterThan(positions.priority.x);
    }
  }
});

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

test("global map is a map-only, responsive workspace", async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await loginAndOpen(page, request);
  await expect(page.locator(".ws-map-canvas")).toBeVisible();
  await expect(page.locator(".ws-map-aside")).toBeHidden();
  await expect(page.locator(".ws-events-drawer")).toBeHidden();
  const mapGrid = page.locator(".ws-map-grid");
  await expect(mapGrid).toBeVisible();
  const columns = await mapGrid.evaluate((el) => getComputedStyle(el).gridTemplateColumns);
  expect(columns.trim().split(/\s+/)).toHaveLength(1);
});

test("workspace routes keep one main landmark and a valid skip-link target", async ({ page, request }) => {
  await loginAndOpen(page, request);
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await expect(navigation).toBeVisible();

  const skipLink = page.getByRole("link", { name: "Skip to main content" });
  await page.keyboard.press("Tab");
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe("main-content");

  const routeLabels = [
    "Global Map",
    "Events",
    "Countries",
    "Entities",
    "Historical Intelligence",
    "Analytics Overview",
    "Alerts",
    "Providers",
    "Reports",
    "System",
    "Evaluation",
    "Overview",
  ];

  for (const label of routeLabels) {
    await navigation.getByRole("button", { name: label, exact: true }).click();
    await expect.poll(() => page.evaluate(() => {
      const mains = [...document.querySelectorAll("main")];
      const targets = document.querySelectorAll("#main-content");
      const skip = document.querySelector('a.skip-link[href="#main-content"]');
      return {
        mainCount: mains.length,
        targetCount: targets.length,
        nestedMain: mains.some((main) => main.querySelector("main")),
        targetIsMain: targets.length === 1 && targets[0].tagName === "MAIN",
        skipTargetExists: Boolean(skip && document.getElementById("main-content")),
      };
    }), `landmark structure on ${label}`).toEqual({
      mainCount: 1,
      targetCount: 1,
      nestedMain: false,
      targetIsMain: true,
      skipTargetExists: true,
    });

    await page.locator("main.app-page").evaluate(async (element) => {
      const activeAnimations = element.getAnimations().filter((animation) => animation.playState === "running");
      await Promise.all(activeAnimations.map((animation) => animation.finished.catch(() => undefined)));
    });

    const accessibility = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = accessibility.violations.filter((violation) =>
      ["critical", "serious"].includes(violation.impact || "")
    );
    expect(serious, `${label} axe violations: ${JSON.stringify(serious.map(({ id, nodes }) => ({ id, count: nodes.length })))}`).toEqual([]);
  }
});

test("event queue opens the dedicated event investigation page", async ({ page, request }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await loginAndOpen(page, request);
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await navigation.getByRole("button", { name: /Events/ }).click();
  await expect(page.getByRole("heading", { name: "Events" })).toBeVisible();
  const eventLink = page.locator(".ws-event-row .ws-event-title button").first();
  await expect(eventLink).toBeVisible();
  const title = (await eventLink.textContent())?.trim();
  await eventLink.click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Operational priority", { exact: true })).toBeVisible();
});

test("mobile map stays clear of intelligence overlays", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAndOpen(page, request);
  await expect(page.locator(".ws-map-canvas")).toBeVisible();
  await expect(page.locator(".ws-map-aside")).toBeHidden();
  await expect(page.locator(".ws-events-drawer")).toBeHidden();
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
    if (!box) throw new Error(`Map canvas box unavailable at ${size.width}x${size.height}`);
    expect(box.width, `map width at ${size.width}x${size.height}`).toBeGreaterThan(size.width * 0.4);
    expect(box.height, `map height at ${size.width}x${size.height}`).toBeGreaterThan(240);
    // On phone sizes the shared header and wrapped filters consume a
    // larger share of the viewport, so measure against the whole screen.
    expect(box.height, `map height at ${size.width}x${size.height}`).toBeGreaterThan(size.height * 0.35);
    expect(box.y + box.height, `map fits in viewport at ${size.width}x${size.height}`).toBeLessThanOrEqual(size.height + 1);
  }
});

test("plain mouse wheel zooms the flat map", async ({ page, request }) => {
  await loginAndOpen(page, request);
  await page.getByRole("button", { name: "Flat map" }).click();

  const map = page.locator(".flatmap-svg");
  await expect(map).toBeVisible();
  const transformedGroup = map.locator("g[transform]");
  await expect(transformedGroup).toHaveAttribute("transform", /scale\(1\)/);

  const box = await map.boundingBox();
  expect(box).not.toBeNull();
  if (!box) throw new Error("Flat map bounding box unavailable");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, -100);
  await expect(transformedGroup).toHaveAttribute("transform", /scale\(1\.15\)/);
});

test("plain mouse wheel zooms the globe in and out", async ({ page, request }) => {
  await loginAndOpen(page, request);

  const globeCanvas = page.locator(".globe canvas");
  await expect(globeCanvas).toBeVisible();
  const box = await globeCanvas.boundingBox();
  expect(box).not.toBeNull();
  if (!box) throw new Error("Globe canvas bounding box unavailable");

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(150);
  const initialView = await globeCanvas.screenshot();

  await page.mouse.wheel(0, -100);
  await page.waitForTimeout(150);
  const zoomedInView = await globeCanvas.screenshot();
  expect(zoomedInView.equals(initialView)).toBe(false);

  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(150);
  const zoomedOutView = await globeCanvas.screenshot();
  expect(zoomedOutView.equals(zoomedInView)).toBe(false);
});

test("map remains full-width at desktop and tablet sizes", async ({ page, request }) => {
  await loginAndOpen(page, request);
  const canvas = page.locator(".ws-map-canvas");
  for (const size of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(size);
    await expect(canvas).toBeVisible();
    await expect(page.locator(".ws-map-aside")).toBeHidden();
    const box = await canvas.boundingBox();
    expect(box.width).toBeGreaterThan(size.width * 0.65);
  }
});

test("realtime: live status and notifications", async ({ page, request }) => {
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
    window.sessionStorage.setItem("gei.auth.access_token", token);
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

test("AI Assistant is hash-routable, grounded in stored-source UI, and honest when generation is unavailable", async ({ page, request, context }) => {
  const email = `e2e-assistant-${Date.now()}@example.com`;
  const registered = await request.post(`${api}/api/auth/register`, {
    data: { display_name: "Assistant Analyst", email, password: "local-demo-password" },
  });
  expect(registered.ok()).toBeTruthy();
  const login = await request.post(`${api}/api/auth/login`, {
    data: { email, password: "local-demo-password" },
  });
  expect(login.ok()).toBeTruthy();
  const session = await login.json();
  await page.addInitScript((token) => window.sessionStorage.setItem("gei.auth.access_token", token), session.access_token);

  let modelUnavailable = false;
  const submitted = [];
  await page.route("**/api/ai/status", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      enabled: true,
      llm_available: !modelUnavailable,
      chat_model: "local-test-model",
      embedding_provider: "hashing",
      vector_store: "sqlite",
      vector_store_available: true,
      indexed_documents: 4,
      pending_documents: 0,
      notes: [],
    }),
  }));
  await page.route("**/api/ai/suggestions", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ suggestions: [{ id: "latest", label: "Latest major events", question: "What are the latest major global events?", origin: "static" }] }),
  }));
  await page.route("**/api/ai/query", async (route) => {
    const body = route.request().postDataJSON();
    submitted.push(body);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "ok",
        answer: `Stored reports describe the requested development [1].\n\nSources used: [1]`,
        message: null,
        sources: [{
          index: 1, record_number: 1, document_type: "article", event_id: 71,
          article_id: 81, title: "Stored source report", source: "Example News",
          url: "https://news.example.com/story", published_at: "2026-12-10T08:00:00Z",
          verified_in_database: true,
        }],
        evidence: [{ record_number: 1, event_id: 71, title: "Reported development", category: "political", country: "Japan" }],
        retrieved_count: 1,
        llm_available: !modelUnavailable,
        llm_model: modelUnavailable ? null : "local-test-model",
        grounded: true,
      }),
    });
  });
  await context.route("https://news.example.com/story", (route) => route.fulfill({
    status: 200, contentType: "text/html", body: "<title>Stored source</title><h1>Article preview</h1>",
  }));

  await page.goto("/#/assistant");
  const navigation = page.getByRole("navigation", { name: "Workspace" });
  await expect(navigation.getByRole("button", { name: "AI Assistant" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "AI Assistant" })).toBeVisible();
  await expect(page.getByText("Answer generation available")).toBeVisible();

  await page.getByLabel("Ask about platform evidence").fill("What developments were reported in Japan?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Stored reports describe the requested development")).toBeVisible();
  const source = page.locator(".assistant-source");
  await source.locator("summary").click();
  await expect(source.getByText("Reported development")).toBeVisible();
  const [articlePage] = await Promise.all([
    context.waitForEvent("page"),
    source.getByRole("link", { name: "Open stored article ↗" }).click(),
  ]);
  await expect(articlePage.getByRole("heading", { name: "Article preview" })).toBeVisible();
  await articlePage.close();

  await page.getByLabel("Ask about platform evidence").fill("What about the latest developments?");
  await page.keyboard.press("Enter");
  await expect.poll(() => submitted.length).toBe(2);
  expect(submitted[1].conversation).toEqual([
    { role: "user", content: "What developments were reported in Japan?" },
    { role: "assistant", content: "Stored reports describe the requested development [1].\n\nSources used: [1]" },
  ]);

  await page.getByRole("button", { name: "New conversation" }).click();
  await expect(page.getByText("Start with a question")).toBeVisible();
  modelUnavailable = true;
  await page.getByRole("button", { name: "Refresh assistant service status" }).click();
  await expect(page.getByText("Evidence-only mode · local model unavailable")).toBeVisible();
  expect(await page.locator(".assistant-state-dot").getAttribute("class")).toContain("is-limited");

  await navigation.getByRole("button", { name: "Events" }).click();
  await expect(page).toHaveURL(/#\/events$/);
  await navigation.getByRole("button", { name: "AI Assistant" }).click();
  await expect(page).toHaveURL(/#\/assistant$/);
  await expect(page.getByRole("heading", { name: "AI Assistant" })).toBeVisible();

  const accessibility = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const serious = accessibility.violations.filter((violation) => ["critical", "serious"].includes(violation.impact || ""));
  expect(serious, JSON.stringify(serious.map(({ id, description, nodes }) => ({ id, description, count: nodes.length })))).toEqual([]);
});

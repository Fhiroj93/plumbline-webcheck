import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { Report, SurveyEvent } from "../src/lib/survey/types";

const sample = JSON.parse(readFileSync("src/data/sample-report.json", "utf8")) as Report;
const open = sample.findings.filter((finding) => finding.severity !== "note");

/** The drawing is finished and the findings are on the page. */
const surveyed = (page: Page) => expect(page.getByRole("heading", { name: `${open.length} things lean` })).toBeVisible({ timeout: 20_000 });

test("the sample shows findings with evidence, a fix, and a page that straightens", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "See a sample survey" }).click();
  await surveyed(page);
  await expect(page).toHaveURL(/\?sample$/);

  const first = page.locator(".finding").first();
  await first.getByRole("button").first().click();
  await expect(first.getByRole("heading", { name: "Seen on the page" })).toBeVisible();
  await expect(first.getByRole("heading", { name: "How to fix it" })).toBeVisible();
  await first.getByRole("checkbox").check({ force: true });
  await expect(page.getByRole("heading", { name: `${open.length - 1} things lean` })).toBeVisible();

  // A long line of code scrolls in its own box and does not push the findings out of the window.
  const coded = page.locator(".finding").nth(2);
  await coded.getByRole("button").first().click();
  await expect(coded.getByRole("button", { name: "Copy the code" })).toBeVisible();
  const box = await coded.boundingBox();
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);

  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save as Markdown" }).click()]);
  expect(file.suggestedFilename()).toBe("marigoldbakery-example-plumbline.md");

  await page.goBack();
  await expect(page.getByRole("textbox", { name: "Type an address" })).toBeVisible();
});

test("a typed address is checked, and a site that does not answer is explained", async ({ page }) => {
  const events: SurveyEvent[] = [
    { type: "step", step: "address", state: "done", detail: "192.0.2.1", ms: 9 },
    { type: "page", page: sample.page },
    { type: "outline", outline: sample.outline },
    { type: "report", report: sample },
  ];
  const refused = { type: "failed", failure: { code: "turned-away", title: "This site does not let us in", message: "It wants proof of being human.", next: [] } } satisfies SurveyEvent;
  await page.route("**/api/check", (route) => {
    const { url } = route.request().postDataJSON() as { url: string };
    const answer = url === "marigoldbakery.example" ? events : [refused];
    return route.fulfill({ contentType: "application/x-ndjson", body: answer.map((event) => JSON.stringify(event)).join("\n") + "\n" });
  });
  await page.route("**/api/speed?*", (route) => route.fulfill({ json: { state: "unavailable", title: "Google is asleep", message: "Try again later." } }));

  await page.goto("/");
  await page.getByRole("textbox", { name: "Type an address" }).fill("marigoldbakery.example");
  await page.keyboard.press("Enter");
  await surveyed(page);
  await expect(page).toHaveURL(/\?url=marigoldbakery\.example$/);
  await expect(page.getByText("Google is asleep")).toBeAttached();

  await page.goto("/?url=closed.example");
  await expect(page.getByRole("heading", { name: refused.failure.title })).toBeInViewport();
});

test("the cord switches the theme, and the choice stays", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Switch to dark" }).press("Enter");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("everyone can use it, in light and in dark", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    for (const path of ["/", "/?sample", "/privacy"]) {
      await page.goto(path);
      if (path === "/?sample") await surveyed(page);
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((item) => `${theme} ${path} ${item.id}: ${item.nodes[0].target}`)).toEqual([]);
    }
  }
});

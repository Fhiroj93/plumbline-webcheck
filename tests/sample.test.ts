import path from "node:path";
import { expect, it } from "vitest";
import { survey } from "@/lib/survey/run";
import { judge } from "@/lib/survey/score";
import type { Report } from "@/lib/survey/types";
import { marigoldWeb, probe } from "./helpers/marigold";

/**
 * The sample on the site is a real survey of a bakery that does not exist. This test makes it again
 * and compares. After changing a check, run "pnpm test -u" to write the new version.
 */
it("matches the sample report on the site", async () => {
  let report = null as Report | null;
  await survey("marigoldbakery.example", { fetch: marigoldWeb(), probe, emit: (event) => void (event.type === "report" && (report = event.report)) });
  const sample = { ...report!, checkedAt: "2026-01-05T07:00:00.000Z" };
  expect(judge(sample.findings, sample.passed).lean).toBeCloseTo(3.79, 1);
  await expect(`${JSON.stringify(sample, null, 1)}\n`).toMatchFileSnapshot(path.resolve(import.meta.dirname, "../src/data/sample-report.json"));
});

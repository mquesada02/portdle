// The Leaderboard filters on a phone (#349): at 375 px one summary line shows
// and the first score row is in the first screen; the summary button opens the
// chips. From `sm` up the chips stay open with no summary line. The test reads
// boxes and takes no screenshot. One project is enough: the viewport is set in
// each test.

import { expect, isReduced, test } from "./fixtures.ts";

test.use({ account: "confirmed" });

test.beforeEach(({ browserName }, testInfo) => {
	test.skip(
		browserName !== "chromium" ||
			isReduced(testInfo) ||
			testInfo.project.name !== "chromium-375-light",
		"A layout test: one Chromium project, with a viewport per test.",
	);
});

const ADDRESS = "/portdle/blitz?tab=leaderboards";

test("at 375 px the summary line and the first score row are in the first screen", async ({
	page,
}) => {
	await page.setViewportSize({ width: 375, height: 667 });
	await page.goto(ADDRESS);
	const summary = page.getByRole("button", {
		name: "All-time · Mixed · Default · Sprint (1m)",
	});
	await expect(summary).toBeVisible();
	await expect(summary).toHaveAttribute("aria-expanded", "false");
	await expect(page.getByRole("radio", { name: "Weekly" })).toBeHidden();
	const row = page.getByRole("cell", { name: "Swift Otter" });
	await expect(row).toBeVisible();
	const box = await row.boundingBox();
	expect(box).not.toBeNull();
	expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(667);
	await summary.click();
	await expect(summary).toHaveAttribute("aria-expanded", "true");
	await expect(page.getByRole("radio", { name: "Weekly" })).toBeAttached();
	await expect(page.getByText("Weekly", { exact: true })).toBeVisible();
});

test("at 1280 px the chips stay open and there is no summary line", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 800 });
	await page.goto(ADDRESS);
	await expect(page.getByText("Weekly", { exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: /All-time ·/ })).toBeHidden();
});

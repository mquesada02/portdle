// One content width (#341): at 1280 px the page heading starts at the same x
// position on Daily, Blitz, Archive, History and Codex, and the Codex grid has
// 3 columns at 1280 px and 2 columns at 375 px. The test reads boxes and takes
// no screenshot. One project is enough: the viewport is set in each test.

import type { Page } from "@playwright/test";
import { expect, isReduced, test } from "./fixtures.ts";
import { seedStorage } from "./seed.ts";

test.use({ timezoneId: "UTC" });

const LAYOUT_PROJECT = "chromium-375-light";

test.beforeEach(({ browserName }, testInfo) => {
	// Fail, not skip, when the project is renamed: no project would run the test.
	if (!testInfo.config.projects.some((p) => p.name === LAYOUT_PROJECT)) {
		throw new Error(`The gate config has no project named ${LAYOUT_PROJECT}.`);
	}
	test.skip(
		browserName !== "chromium" ||
			isReduced(testInfo) ||
			testInfo.project.name !== LAYOUT_PROJECT,
		"A layout test: one Chromium project, with a viewport per test.",
	);
});

const PAGES = ["daily", "blitz", "archive", "history", "codex"];

async function headingX(page: Page, name: string): Promise<number> {
	await page.goto(name === "daily" ? "/portdle/" : `/portdle/${name}`);
	// A page swaps its loading heading for the loaded one: poll for the box.
	const heading = page.getByRole("heading", { level: 1 });
	let x: number | undefined;
	await expect
		.poll(
			async () => {
				x = (await heading.boundingBox())?.x;
				return x;
			},
			{ message: `the heading of ${name} has a box` },
		)
		.toBeDefined();
	return x as number;
}

// The number of distinct x positions of the cards of the Protocols group: one
// per column. The seeded Codex holds four protocols (gate/seed.ts).
async function columnCount(page: Page): Promise<number> {
	await page.goto("/portdle/codex");
	await expect(page.getByText("Seen 4 /")).toBeVisible();
	const cards = page
		.getByRole("list", { name: /^Protocols/ })
		.getByRole("listitem");
	await expect(cards.first()).toBeVisible();
	const positions = new Set<number>();
	for (const card of await cards.all()) {
		const box = await card.boundingBox();
		positions.add(Math.round((box as { x: number }).x));
	}
	return positions.size;
}

test("The page heading starts at one x position on every page", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await seedStorage(page);
	const positions: number[] = [];
	for (const name of PAGES) {
		positions.push(await headingX(page, name));
	}
	expect(positions).toEqual(PAGES.map(() => positions[0]));
});

test("The Codex grid has 3 columns at 1280 px", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await seedStorage(page);
	expect(await columnCount(page)).toBe(3);
});

test("The Codex grid has 2 columns at 375 px", async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await seedStorage(page);
	expect(await columnCount(page)).toBe(2);
});

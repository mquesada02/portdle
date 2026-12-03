// The not-found page (#347) on the built site: an unknown address is served
// through 404.html, as GitHub Pages does, and the app shows its own page in the
// shell, with no tab current and a link to today's Daily.

import { expect, isReduced, test } from "./fixtures.ts";
import { restShot } from "./motion.ts";
import { seedStorage } from "./seed.ts";

test.use({ timezoneId: "UTC" });

test("An unknown address shows the not-found page at rest", async ({
	page,
}, testInfo) => {
	test.skip(isReduced(testInfo), "A screen at rest.");
	await seedStorage(page);
	const response = await page.goto("/portdle/nowhere");
	expect(response?.status()).toBe(404);
	await expect(
		page.getByRole("heading", { level: 1, name: "Page not found" }),
	).toBeVisible();
	await expect(page.getByText("This page does not exist.")).toBeVisible();
	await expect(
		page.getByRole("navigation", { name: "Main" }).locator("[aria-current]"),
	).toHaveCount(0);
	await restShot(page, "not-found");
});

test("The link of the not-found page shows today's Daily", async ({
	page,
}, testInfo) => {
	test.skip(isReduced(testInfo), "A behavior test: one motion setting.");
	await seedStorage(page);
	await page.goto("/portdle/nowhere");
	await page.getByRole("link", { name: "Go to today's Daily" }).click();
	await expect(page).toHaveURL(/\/portdle\/$/);
	await expect(
		page.getByRole("navigation", { name: "Main" }).getByRole("link", {
			name: "Daily",
		}),
	).toHaveAttribute("aria-current", "page");
});

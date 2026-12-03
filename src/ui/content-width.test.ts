import { expect, test } from "vitest";

const sources = import.meta.glob<string>(
	[
		"../**/*.ts",
		"../**/*.tsx",
		"!../**/*.test.ts",
		"!../**/*.test.tsx",
		"!./content-width.ts",
	],
	{ query: "?raw", import: "default", eager: true },
);

test("the page content width is written only in content-width.ts", () => {
	expect(Object.keys(sources).length).toBeGreaterThan(10);
	const offenders = Object.entries(sources)
		.filter(([, text]) => /sm:max-w-lg/.test(text))
		.map(([file]) => file);
	expect(offenders).toEqual([]);
});

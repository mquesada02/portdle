import { expect, test } from "vitest";
import { endLabel } from "./end-label";

const sources = import.meta.glob<string>(
	[
		"../**/*.ts",
		"../**/*.tsx",
		"!../**/*.test.ts",
		"!../**/*.test.tsx",
		"!./end-label.ts",
	],
	{ query: "?raw", import: "default", eager: true },
);

test("endLabel gives the words of each end reason", () => {
	expect(endLabel("timeout")).toBe("Time's up");
	expect(endLabel("lives")).toBe("Out of lives");
});

test("the end reason words are written only in end-label.ts", () => {
	expect(Object.keys(sources).length).toBeGreaterThan(10);
	const offenders = Object.entries(sources)
		.filter(([, text]) => /Time's up|Out of lives/.test(text))
		.map(([file]) => file);
	expect(offenders).toEqual([]);
});

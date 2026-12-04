import { expect, test } from "vitest";
import { DEFAULT_BLITZ_SEARCH, parseBlitzSearch } from "./blitz-url";

const VALID = {
	tab: "leaderboards",
	window: "weekly",
	category: "protocols",
	orientation: "inverted",
	mode: "survival",
} as const;

test("a missing search gives the defaults", () => {
	expect(parseBlitzSearch({})).toEqual(DEFAULT_BLITZ_SEARCH);
});

test("each parameter keeps a valid value and leaves the others at their default", () => {
	for (const [key, value] of Object.entries(VALID)) {
		expect(parseBlitzSearch({ [key]: value })).toEqual({
			...DEFAULT_BLITZ_SEARCH,
			[key]: value,
		});
	}
});

test("all valid values together are kept", () => {
	expect(parseBlitzSearch(VALID)).toEqual(VALID);
});

test("each parameter falls back to its default for an invalid value", () => {
	const invalid = ["bogus", "", 7, ["weekly"], { a: 1 }, null, true];
	for (const key of Object.keys(VALID) as (keyof typeof VALID)[]) {
		for (const value of invalid) {
			expect(parseBlitzSearch({ ...VALID, [key]: value })).toEqual({
				...VALID,
				[key]: DEFAULT_BLITZ_SEARCH[key],
			});
		}
	}
});

import { expect, test } from "vitest";

const sources = import.meta.glob<string>(["./*.tsx", "!./*.test.tsx"], {
	query: "?raw",
	import: "default",
	eager: true,
});

test("no loading text in the UI source ends with three periods or a period", () => {
	expect(Object.keys(sources).length).toBeGreaterThan(10);
	const offenders = Object.entries(sources)
		.filter(([, text]) =>
			/Loading[^"'`<{}\n]*(\.\.\.|\.(?=["'`<\n]))/.test(text),
		)
		.map(([file]) => file);
	expect(offenders).toEqual([]);
});

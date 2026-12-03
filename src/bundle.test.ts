import { expect, test } from "vitest";

// Product code: every source file that is not a test or a test helper.
const product = import.meta.glob<string>(
	["./**/*.{ts,tsx}", "!./**/*.test.*", "!./test/**"],
	{ query: "?raw", import: "default", eager: true },
);

function filesMatching(pattern: RegExp): string[] {
	return Object.entries(product)
		.filter(([, source]) => pattern.test(source))
		.map(([path]) => path);
}

test("the glob sees product files", () => {
	expect(Object.keys(product)).toContain("./remote/supabase.ts");
});

test("no product file imports the catalog or Schedule fixtures", () => {
	expect(
		filesMatching(/\bfrom\s+["'][^"']*(catalogs|test\/fixtures)\//),
	).toEqual([]);
});

test("the Supabase library is imported only as a type or lazily", () => {
	expect(
		filesMatching(/^import\s+(?!type\b)[^;]*["']@supabase\/supabase-js["']/m),
	).toEqual([]);
});

test("no product file sets text in capitals or at 11 px in a label", () => {
	expect(filesMatching(/\buppercase\b/)).toEqual([]);
	// The tab bar labels in the shell stay at 11 px (ticket #342 leaves them).
	expect(
		filesMatching(/text-\[11px\]/).filter((path) => path !== "./ui/shell.tsx"),
	).toEqual([]);
});

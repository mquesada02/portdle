import { expect, test } from "vitest";

const sources = import.meta.glob<string>(["./helpers.ts"], {
	query: "?raw",
	import: "default",
	eager: true,
});

test("the plain test helpers import nothing from the UI layer", () => {
	const [text] = Object.values(sources);
	expect(text).toBeDefined();
	const imports = [...(text ?? "").matchAll(/from\s+["']([^"']+)["']/g)].map(
		(found) => found[1] ?? "",
	);
	expect(imports.length).toBeGreaterThan(0);
	expect(imports.filter((path) => /(^|\/)ui(\/|$)/.test(path))).toEqual([]);
});

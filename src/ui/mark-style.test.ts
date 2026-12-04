import { describe, expect, it } from "vitest";
import type { Mark } from "../engine/marks";
import { tileMarkClasses } from "./mark-style";

const TILE_CLASSES: Record<Mark, string> = {
	placed: "border-emerald-500 bg-emerald-500 text-zinc-900",
	present: "border-yellow-500 bg-yellow-500 text-zinc-900",
	absent:
		"border-zinc-500 dark:border-zinc-600 bg-zinc-500 text-white dark:bg-zinc-600",
};

describe("tileMarkClasses", () => {
	it.each(Object.keys(TILE_CLASSES) as Mark[])(
		"gives the border and background classes of %s",
		(mark) => {
			expect(tileMarkClasses(mark)).toBe(TILE_CLASSES[mark]);
		},
	);
});

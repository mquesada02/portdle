import { cleanup, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { renderBlitz } from "../test/ui-helpers";
import { CONTENT_WIDTH } from "./content-width";

// The real started state, with a current puzzle that is not in the catalog.
vi.mock("../engine/blitz", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../engine/blitz")>();
	return {
		...actual,
		startBlitz: (...args: Parameters<typeof actual.startBlitz>) => {
			const started = actual.startBlitz(...args);
			return "error" in started
				? started
				: { ...started, currentId: "not-in-the-catalog" };
		},
	};
});

afterEach(() => {
	cleanup();
});

test("the Blitz fallback heading has the class list of the Blitz page heading", async () => {
	await renderBlitz();
	const pageHeading = screen.getByRole("heading", { level: 1, name: "Blitz" });
	const pageClasses = pageHeading.className;
	expect(pageClasses).toBe("text-2xl font-bold tracking-tight");

	const user = userEvent.setup();
	await user.click(screen.getByRole("button", { name: "New run" }));
	await user.click(screen.getByRole("button", { name: "Start" }));

	expect(screen.queryByRole("button", { name: "New run" })).toBeNull();
	const fallbackHeading = screen.getByRole("heading", {
		level: 1,
		name: "Blitz",
	});
	expect(fallbackHeading.className).toBe(pageClasses);
});

test("the Blitz fallback main has the content width of the other Blitz states", async () => {
	await renderBlitz();
	const pageMain = screen.getByRole("main");
	expect(pageMain.className).toContain(CONTENT_WIDTH);

	const user = userEvent.setup();
	await user.click(screen.getByRole("button", { name: "New run" }));
	await user.click(screen.getByRole("button", { name: "Start" }));

	expect(screen.queryByRole("button", { name: "New run" })).toBeNull();
	expect(screen.getByRole("main").className).toContain(CONTENT_WIDTH);
});

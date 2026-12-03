import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { PageHeading } from "./page-heading";

afterEach(() => {
	cleanup();
});

test("PageHeading renders a level 1 heading with the page heading classes and the given id", () => {
	render(<PageHeading id="title">History</PageHeading>);
	const heading = screen.getByRole("heading", { level: 1, name: "History" });
	expect(heading.id).toBe("title");
	expect(heading.className).toBe("text-2xl font-bold tracking-tight");
});

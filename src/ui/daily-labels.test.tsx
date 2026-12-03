import { createMemoryHistory } from "@tanstack/react-router";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { createPersist } from "../persist/storage";
import { createFakeRemote } from "../test/fake-remote";
import { loaded, memoryStore, stubMatchMedia } from "../test/helpers";
import { App } from "./app";

async function renderDaily() {
	stubMatchMedia();
	const persist = createPersist(memoryStore());
	persist.writeHowToSeen();
	const history = createMemoryHistory({ initialEntries: ["/portdle/"] });
	render(
		<App persist={persist} remote={createFakeRemote()} history={history} />,
	);
	await screen.findByRole("navigation", { name: "Main" });
	await loaded();
}

afterEach(() => {
	cleanup();
});

test("the Daily label reads in sentence case", async () => {
	await renderDaily();
	expect(screen.getByText("Which port is")).toBeTruthy();
});

test("the Daily meta line and try counter use the body font with tabular figures", async () => {
	await renderDaily();
	const meta = screen.getByText(/^#\d+ · \d{4}-\d{2}-\d{2}$/);
	const counter = screen.getByText("0 / 6");
	for (const element of [meta, counter]) {
		expect(element.classList.contains("tabular-nums")).toBe(true);
		expect(element.classList.contains("font-mono")).toBe(false);
	}
});

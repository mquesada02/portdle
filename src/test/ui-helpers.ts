import { createMemoryHistory } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { createPersist } from "../persist/storage";
import { App } from "../ui/app";
import { createFakeRemote, type FakeRemote } from "./fake-remote";
import { loaded, memoryStore, stubMatchMedia } from "./helpers";

// Renders the App at the Blitz address with How to play already seen, waits
// for the shell and the server reads, and returns the persist store.
export async function renderBlitz(
	options: {
		persist?: ReturnType<typeof createPersist>;
		remote?: FakeRemote;
		reducedMotion?: boolean;
		random?: () => number;
	} = {},
) {
	stubMatchMedia(false, options.reducedMotion ?? false);
	const persist = options.persist ?? createPersist(memoryStore());
	persist.writeHowToSeen();
	render(
		createElement(App, {
			persist,
			remote: options.remote ?? createFakeRemote(),
			history: createMemoryHistory({ initialEntries: ["/portdle/blitz"] }),
			random: options.random,
		}),
	);
	await screen.findByRole("navigation", { name: "Main" });
	await loaded();
	return persist;
}

export { OFFLINE_MESSAGE, SERVER_MESSAGE } from "../ui/server-data";

import { createMemoryHistory } from "@tanstack/react-router";
import {
	cleanup,
	render,
	screen,
	waitFor,
	within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import theme from "tailwindcss/theme.css?raw";
import { afterEach, expect, test, vi } from "vitest";
import type { DailyPersist } from "../engine/types";
import { createPersist } from "../persist/storage";
import type { AccountState, DailyGlobalStats } from "../remote/remote";
import { lowestContrast, parsePalette } from "../test/contrast";
import { dailyOn, padToAnswer, UTC_TODAY } from "../test/dailies";
import {
	createFakeRemote,
	dailyStatsId,
	type FakeRemote,
} from "../test/fake-remote";
import {
	loaded,
	memoryStore,
	portDigits,
	stubMatchMedia,
} from "../test/helpers";
import { OFFLINE_MESSAGE, SERVER_MESSAGE } from "../test/ui-helpers";
import { App } from "./app";

const mixedAnswer = dailyOn("mixed");

const SIGNED_IN: AccountState = {
	status: "signedIn",
	accountId: "u1",
	displayName: "Ada L.",
	nameConfirmed: true,
};

const TOTALS: DailyGlobalStats = {
	players: 8,
	wins: 6,
	losses: 2,
	byTries: [1, 0, 3, 2, 0, 0],
};

function wonIn(tries: number, late?: boolean): DailyPersist {
	return {
		status: "won",
		guesses: Array.from({ length: tries }, (_, index) => ({
			port: index + 1,
			result: index === tries - 1 ? "correct" : "miss",
			identified: null,
		})),
		...(late === undefined ? {} : { late }),
	};
}

async function renderDaily(options: {
	remote: FakeRemote;
	persist?: ReturnType<typeof createPersist>;
}) {
	stubMatchMedia();
	const persist = options.persist ?? createPersist(memoryStore());
	persist.writeHowToSeen();
	const history = createMemoryHistory({ initialEntries: ["/portdle/"] });
	render(<App persist={persist} remote={options.remote} history={history} />);
	await screen.findByRole("navigation", { name: "Main" });
	await loaded();
	return persist;
}

async function winMixed(user: ReturnType<typeof userEvent.setup>) {
	await user.type(portDigits(), padToAnswer(mixedAnswer.port, mixedAnswer));
	await user.click(screen.getByRole("button", { name: "Submit" }));
}

function block() {
	return screen.getByRole("heading", { name: "Global stats" })
		.parentElement as HTMLElement;
}

function stat(label: string): string | undefined {
	return (
		within(block()).getByText(label).nextElementSibling?.textContent ??
		undefined
	);
}

// The text of the rows marked as the player's own result.
function currentRows(): Array<string | null> {
	return within(block())
		.getAllByRole("listitem")
		.filter((row) => row.getAttribute("aria-current") === "true")
		.map((row) => row.textContent);
}

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

test("signed out: finishing shows the totals with the own bar highlighted", async () => {
	const user = userEvent.setup();
	const remote = createFakeRemote();
	remote.dailyStats[dailyStatsId("mixed", UTC_TODAY)] = TOTALS;
	await renderDaily({ remote });
	expect(screen.queryByRole("heading", { name: "Global stats" })).toBeNull();
	await winMixed(user);
	await within(block()).findByText("8");
	expect(stat("Players")).toBe("8");
	expect(stat("Solve rate")).toBe("75%");
	const rows = within(block()).getAllByRole("listitem");
	expect(rows.map((row) => row.textContent)).toEqual([
		"113%",
		"20%",
		"338%",
		"425%",
		"50%",
		"60%",
		"Lost25%",
	]);
	expect(currentRows()).toEqual(["113%"]);
	expect(remote.dailyStatsCalls).toBe(1);
});

function bars(): HTMLElement[] {
	return within(block())
		.getAllByRole("listitem")
		.map((row) => row.querySelector(".flex-1 > div") as HTMLElement);
}

function expectBarContrast(all: HTMLElement[]) {
	expect(
		lowestContrast(
			all.map((bar) => bar.className),
			parsePalette(theme),
		),
	).toBeGreaterThanOrEqual(4.5);
}

test("every bar meets 4.5:1 in both themes and the own bar stays distinct (won)", async () => {
	const user = userEvent.setup();
	const remote = createFakeRemote();
	remote.dailyStats[dailyStatsId("mixed", UTC_TODAY)] = TOTALS;
	await renderDaily({ remote });
	await winMixed(user);
	await within(block()).findByText("8");
	const all = bars();
	expect(all).toHaveLength(7);
	expectBarContrast(all);
	expect(currentRows()).toEqual(["113%"]);
	for (const [index, bar] of all.entries()) {
		expect(bar.className.includes("bg-emerald-500")).toBe(index === 0);
	}
});

test("every bar meets 4.5:1 in both themes and the own bar stays distinct (lost)", async () => {
	const remote = createFakeRemote();
	remote.dailyStats[dailyStatsId("mixed", UTC_TODAY)] = TOTALS;
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, {
		status: "lost",
		guesses: Array.from({ length: 6 }, (_, index) => ({
			port: index + 1,
			result: "miss" as const,
			identified: null,
		})),
		late: false,
	});
	await renderDaily({ remote, persist });
	await within(block()).findByText("8");
	const all = bars();
	expectBarContrast(all);
	for (const [index, bar] of all.entries()) {
		expect(bar.className.includes("bg-emerald-500")).toBe(index === 6);
	}
});

test("a lost result highlights the Lost row", async () => {
	const remote = createFakeRemote();
	remote.dailyStats[dailyStatsId("mixed", UTC_TODAY)] = TOTALS;
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, {
		status: "lost",
		guesses: Array.from({ length: 6 }, (_, index) => ({
			port: index + 1,
			result: "miss" as const,
			identified: null,
		})),
		late: false,
	});
	await renderDaily({ remote, persist });
	await within(block()).findByText("8");
	expect(currentRows()).toEqual(["Lost25%"]);
});

test("an unfinished Daily shows no block and makes no read", async () => {
	const user = userEvent.setup();
	const remote = createFakeRemote();
	await renderDaily({ remote });
	await user.type(portDigits(), padToAnswer(1, mixedAnswer));
	await user.click(screen.getByRole("button", { name: "Submit" }));
	expect(screen.queryByRole("heading", { name: "Global stats" })).toBeNull();
	expect(remote.dailyStatsCalls).toBe(0);
});

test("a reopened finished board shows the block again", async () => {
	const remote = createFakeRemote();
	remote.dailyStats[dailyStatsId("mixed", UTC_TODAY)] = TOTALS;
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(3, false));
	await renderDaily({ remote, persist });
	await within(block()).findByText("8");
	expect(currentRows()).toEqual(["338%"]);
	expect(screen.queryByText("Late play, not counted")).toBeNull();
});

test("signed in: pending changes are pushed before the read", async () => {
	const user = userEvent.setup();
	const remote = createFakeRemote(SIGNED_IN);
	remote.dailyStats[dailyStatsId("mixed", UTC_TODAY)] = TOTALS;
	await renderDaily({ remote });
	await winMixed(user);
	await within(block()).findByText("8");
	expect(remote.pushesAtStatsRead[0]).toBeGreaterThanOrEqual(1);
	expect(remote.rows.dailies[`mixed|${UTC_TODAY}`]?.status).toBe("won");
});

test("a late play shows the note and keeps the own highlight", async () => {
	const remote = createFakeRemote();
	remote.dailyStats[dailyStatsId("mixed", UTC_TODAY)] = TOTALS;
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(4, true));
	await renderDaily({ remote, persist });
	await within(block()).findByText("8");
	expect(within(block()).getByText("Late play, not counted")).toBeTruthy();
	expect(currentRows()).toEqual(["425%"]);
});

test("with no players the count shows, the solve rate is a dash, and the own bar stays", async () => {
	const remote = createFakeRemote();
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(2, false));
	await renderDaily({ remote, persist });
	await within(block()).findByText("0");
	expect(stat("Players")).toBe("0");
	expect(stat("Solve rate")).toBe("-");
	const rows = within(block()).getAllByRole("listitem");
	expect(rows.every((row) => row.textContent?.endsWith("0%"))).toBe(true);
	expect(rows[1]?.getAttribute("aria-current")).toBe("true");
});

test("a loading line shows until the read answers", async () => {
	const remote = createFakeRemote();
	const release = remote.holdDailyStats();
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(2, false));
	await renderDaily({ remote, persist });
	const line = await screen.findByText("Loading global stats…");
	expect(line.closest(".text-center")).toBeTruthy();
	release();
	await waitFor(() =>
		expect(screen.queryByText("Loading global stats…")).toBeNull(),
	);
	expect(stat("Players")).toBe("0");
});

test("a failed read shows the server message and Try again, and leaves the Reveal and Share", async () => {
	const remote = createFakeRemote();
	remote.failDailyStats = true;
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(2, false));
	await renderDaily({ remote, persist });
	await screen.findByText(SERVER_MESSAGE);
	expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
	expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
	expect(screen.getByText("Played")).toBeTruthy();
});

test("Try again reloads the global stats, shows the loading line, then the totals", async () => {
	const remote = createFakeRemote();
	remote.dailyStats[dailyStatsId("mixed", UTC_TODAY)] = TOTALS;
	remote.failDailyStats = true;
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(2, false));
	await renderDaily({ remote, persist });
	await screen.findByText(SERVER_MESSAGE);
	remote.failDailyStats = false;
	const release = remote.holdDailyStats();
	const user = userEvent.setup();
	await user.click(screen.getByRole("button", { name: "Try again" }));
	await screen.findByText("Loading global stats…");
	expect(screen.queryByText(SERVER_MESSAGE)).toBeNull();
	release();
	await waitFor(() => expect(stat("Players")).toBe("8"));
	expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
	expect(remote.dailyStatsCalls).toBe(2);
	expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
});

test("offline, a failed read shows the offline message with Try again", async () => {
	vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
	const remote = createFakeRemote();
	remote.failDailyStats = true;
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(2, false));
	await renderDaily({ remote, persist });
	await screen.findByText(OFFLINE_MESSAGE);
	expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
});

test("a read that answers after the player left leaves the new screen without a block", async () => {
	const user = userEvent.setup();
	const remote = createFakeRemote();
	const release = remote.holdDailyStats();
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(2, false));
	await renderDaily({ remote, persist });
	await screen.findByText("Loading global stats…");
	await user.click(screen.getByRole("link", { name: "Protocols" }));
	release();
	await waitFor(() =>
		expect(screen.queryByText("Loading global stats…")).toBeNull(),
	);
	expect(screen.queryByRole("heading", { name: "Global stats" })).toBeNull();
	expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
});

test("leaving the screen aborts the request of the read, and a late answer shows nothing", async () => {
	const user = userEvent.setup();
	const remote = createFakeRemote();
	const release = remote.holdDailyStats();
	const read = remote.readDailyStats;
	const signals: Array<AbortSignal | undefined> = [];
	remote.readDailyStats = (category, date, signal) => {
		signals.push(signal);
		return read(category, date, signal);
	};
	const persist = createPersist(memoryStore());
	persist.writeDaily("mixed", UTC_TODAY, wonIn(2, false));
	await renderDaily({ remote, persist });
	await screen.findByText("Loading global stats…");
	await waitFor(() => expect(signals).toHaveLength(1));
	expect(signals[0]?.aborted).toBe(false);
	await user.click(screen.getByRole("link", { name: "Protocols" }));
	expect(signals[0]?.aborted).toBe(true);
	release();
	await waitFor(() =>
		expect(screen.queryByText("Loading global stats…")).toBeNull(),
	);
	expect(screen.queryByRole("heading", { name: "Global stats" })).toBeNull();
});

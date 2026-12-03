// The Blitz address: /blitz?tab=<t>&window=<w>&category=<c>&orientation=<o>&mode=<m>.
// The tab and the Leaderboard filters live here, so a player can share or keep
// one board. The values are the value strings of the choices in blitz-choices.

import type { BlitzMode, DailyCategory, Orientation } from "../engine/types";
import type { LeaderboardWindow } from "../remote/remote";
import { CATEGORIES, MODES, ORIENTATIONS, WINDOWS } from "./blitz-choices";

export type BlitzTab = "play" | "leaderboards";

export type BlitzSearch = {
	tab: BlitzTab;
	window: LeaderboardWindow;
	category: DailyCategory;
	orientation: Orientation;
	mode: BlitzMode;
};

export const DEFAULT_BLITZ_SEARCH: BlitzSearch = {
	tab: "play",
	window: "allTime",
	category: "mixed",
	orientation: "default",
	mode: "sprint",
};

const TAB_VALUES: BlitzTab[] = ["play", "leaderboards"];

function pick<T extends string>(
	value: unknown,
	allowed: readonly T[],
	fallback: T,
): T {
	return allowed.find((item) => item === value) ?? fallback;
}

// The route's `validateSearch`. A missing or invalid value (also one that the
// router parsed as a number, array or object) becomes its default. It never
// throws.
export function parseBlitzSearch(search: Record<string, unknown>): BlitzSearch {
	const defaults = DEFAULT_BLITZ_SEARCH;
	return {
		tab: pick(search.tab, TAB_VALUES, defaults.tab),
		window: pick(
			search.window,
			WINDOWS.map((item) => item.value),
			defaults.window,
		),
		category: pick(
			search.category,
			CATEGORIES.map((item) => item.value),
			defaults.category,
		),
		orientation: pick(
			search.orientation,
			ORIENTATIONS.map((item) => item.value),
			defaults.orientation,
		),
		mode: pick(
			search.mode,
			MODES.map((item) => item.value),
			defaults.mode,
		),
	};
}

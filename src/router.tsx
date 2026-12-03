import {
	createRootRouteWithContext,
	createRoute,
	createRouter,
	type RouterHistory,
	redirect,
	stripSearchParams,
} from "@tanstack/react-router";
import { useCallback } from "react";
import type { Persist } from "./persist/storage";
import type { Remote } from "./remote/remote";
import type { Sync } from "./sync/sync";
import { ArchiveBoardPage, ArchivePage } from "./ui/archive-page";
import { BlitzPage } from "./ui/blitz-page";
import {
	type BlitzSearch,
	DEFAULT_BLITZ_SEARCH,
	parseBlitzSearch,
} from "./ui/blitz-url";
import { parseBoardSearch } from "./ui/board-url";
import { CodexPage } from "./ui/codex-page";
import { DailyPage, ROUTE_FOR } from "./ui/daily-page";
import { HISTORY_SEGMENTS, HistoryPage } from "./ui/history-page";
import { NotFoundPage } from "./ui/not-found-page";
import type { ServerStore } from "./ui/server-store";
import { Shell } from "./ui/shell";

// The paths of each switcher's links. A change between two paths of one
// switcher is a switcher change: only its content region rises. Every other
// change, the Archive's included, is a screen change, because the frame
// around the content changes too (#246).
const SWITCHER_PATHS: string[][] = [
	Object.values(ROUTE_FOR),
	HISTORY_SEGMENTS.map((segment) => segment.to),
];

function isSwitcherChange(from: string, to: string): boolean {
	return (
		from === to ||
		SWITCHER_PATHS.some((paths) => paths.includes(from) && paths.includes(to))
	);
}

// Absent on a build with no hosted backend; present, it holds both halves.
export type Backend = { remote: Remote; sync: Sync };

export type RouterContext = {
	persist: Persist;
	backend?: Backend;
	remount: () => void;
	serverStore: ServerStore;
	random: () => number;
};

const rootRoute = createRootRouteWithContext<RouterContext>()({
	component: Shell,
	notFoundComponent: NotFoundPage,
});

const mixedRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/",
	component: function MixedPage() {
		return <DailyPage category="mixed" />;
	},
});

const protocolsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/protocols",
	component: function ProtocolsPage() {
		return <DailyPage category="protocols" />;
	},
});

const applicationsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/applications",
	component: function ApplicationsPage() {
		return <DailyPage category="applications" />;
	},
});

const archiveRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/archive",
	component: ArchivePage,
});

const archiveBoardRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/archive/board",
	validateSearch: parseBoardSearch,
	component: function ArchiveBoard() {
		const { category, date } = archiveBoardRoute.useSearch();
		return <ArchiveBoardPage category={category} date={date} />;
	},
});

const blitzRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/blitz",
	validateSearch: parseBlitzSearch,
	// Default values stay out of the address, so a plain link to /blitz is the
	// address of the page and a shared address holds only what differs.
	search: { middlewares: [stripSearchParams(DEFAULT_BLITZ_SEARCH)] },
	component: function BlitzRoute() {
		const search = blitzRoute.useSearch();
		const navigate = blitzRoute.useNavigate();
		// A change replaces the address, so Back leaves Blitz instead of stepping
		// through the filters. Only a tab change plays the router's switcher
		// transition; a filter change keeps the page still.
		const onSearchChange = useCallback(
			(patch: Partial<BlitzSearch>) =>
				navigate({
					search: (current: BlitzSearch) => ({ ...current, ...patch }),
					replace: true,
					viewTransition: "tab" in patch ? undefined : false,
				}),
			[navigate],
		);
		return <BlitzPage search={search} onSearchChange={onSearchChange} />;
	},
});

const historyRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/history",
	component: function HistoryDailyPage() {
		return <HistoryPage segment="daily" />;
	},
});

const historyBlitzRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/history/blitz",
	component: function HistoryBlitzPage() {
		return <HistoryPage segment="blitz" />;
	},
});

const codexRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/codex",
	component: CodexPage,
});

// The Help page is gone; this route stays registered only so the old
// address keeps resolving, redirecting straight to the Daily.
const helpRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/help",
	beforeLoad: () => {
		throw redirect({ to: "/" });
	},
});

const routeTree = rootRoute.addChildren([
	mixedRoute,
	protocolsRoute,
	applicationsRoute,
	archiveRoute,
	archiveBoardRoute,
	blitzRoute,
	historyRoute,
	historyBlitzRoute,
	codexRoute,
	helpRoute,
]);

export type AppRouter = ReturnType<typeof createAppRouter>;

export function createAppRouter(options: {
	persist: Persist;
	backend?: Backend;
	remount: () => void;
	history?: RouterHistory;
	serverStore: ServerStore;
	random: () => number;
}) {
	return createRouter({
		routeTree,
		context: {
			persist: options.persist,
			backend: options.backend,
			remount: options.remount,
			serverStore: options.serverStore,
			random: options.random,
		},
		basepath: "/portdle",
		history: options.history,
		defaultPendingMinMs: 0,
		defaultViewTransition: {
			types: ({ fromLocation, toLocation }) => {
				// No prior location means the initial page load, not a nav or
				// wordmark tap; play no transition rather than animate a fresh
				// page's first paint.
				if (!fromLocation) {
					return false;
				}
				// A navigation on a server has no window.
				if (typeof window === "undefined") {
					return false;
				}
				if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
					return false;
				}
				return isSwitcherChange(fromLocation.pathname, toLocation.pathname)
					? ["switcher"]
					: ["screen"];
			},
		},
	});
}

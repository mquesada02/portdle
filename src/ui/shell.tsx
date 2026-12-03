import {
	Link,
	Outlet,
	rootRouteId,
	trimPathRight,
	useLinkProps,
	useRouteContext,
	useRouterState,
} from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useState } from "react";
import type { Theme } from "../persist/storage";
import { AccountMenu } from "./account-menu";
import { useAfterFirstRender } from "./after-first-render";
import { HEAD } from "./head";
import { HowTo } from "./how-to";
import { NAV, onScreen } from "./nav";
import { ProgressNotice } from "./notice";
import { usePulled } from "./pulled";
import { syncHead } from "./sync-head";
import {
	applyHtmlTheme,
	effectiveTheme,
	oppositeTheme,
	prefersDarkScheme,
} from "./theme";
import { runViewTransition } from "./view-transition";

const PERSON = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20a8 8 0 0 1 16 0";

const HELP =
	"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01";

function NavIcon({ d }: { d: string }) {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			width="20"
			height="20"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			strokeLinecap="round"
			strokeLinejoin="round"
		>
			<path d={d} />
		</svg>
	);
}

function SunIcon() {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			width="1.25rem"
			height="1.25rem"
		>
			<circle cx="12" cy="12" r="4" fill="currentColor" />
			<path
				d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
				stroke="currentColor"
				strokeWidth="2"
				fill="none"
			/>
		</svg>
	);
}

function MoonIcon() {
	return (
		<svg
			aria-hidden="true"
			viewBox="0 0 24 24"
			width="1.25rem"
			height="1.25rem"
		>
			<path
				d="M21 14.5A8.5 8.5 0 1 1 9.5 3 7 7 0 0 0 21 14.5z"
				fill="currentColor"
			/>
		</svg>
	);
}

const ICON_BUTTON =
	"rounded-lg p-2 text-zinc-600 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-800";

// "auto": the How-to opened by itself for a new player; "button": the player
// opened it.
type HowToState = "closed" | "auto" | "button";

export function Shell() {
	const { persist, backend, remount } = useRouteContext({
		from: "__root__",
	});
	// Both are read after the first render (null: the theme is not read yet), so
	// the first render is the same for every player.
	const [storedTheme, setStoredTheme] = useAfterFirstRender<Theme | null>(
		() => persist.readTheme(),
		null,
	);
	// A pull can bring the theme chosen on another device.
	usePulled(
		(change) => change.kind === "theme",
		() => setStoredTheme(persist.readTheme()),
	);
	const [howTo, setHowTo] = useAfterFirstRender<HowToState>(
		() => (persist.readHowToSeen() ? "closed" : "auto"),
		"closed",
	);
	const [saveWarning, setSaveWarning] = useState(false);
	const effective =
		storedTheme === null
			? null
			: effectiveTheme(storedTheme, prefersDarkScheme());
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});
	// The last match is the page's own route. On an unknown path the page is the
	// not-found page and `routeId` is undefined: the last match is then the root,
	// or a page route that the address goes below (such as /blitz/x) and does not
	// cover. The not-found page has no head entry and no current tab.
	const routeId = useRouterState({
		select: (state): string | undefined => {
			const last = state.matches.at(-1);
			return last !== undefined &&
				last.routeId !== rootRouteId &&
				trimPathRight(last.pathname) === trimPathRight(state.location.pathname)
				? last.routeId
				: undefined;
		},
	});
	const isKnownPage = routeId !== undefined;
	useEffect(() => {
		syncHead(routeId ? HEAD[routeId] : undefined);
	}, [routeId]);
	// The wordmark always links to Daily; it is not a "current page" indicator,
	// so the router's auto-injected aria-current/data-status are dropped.
	const wordmarkAllProps = useLinkProps({ to: "/", activeProps: {} }) as Record<
		string,
		unknown
	>;
	const {
		"aria-current": _wordmarkAriaCurrent,
		"data-status": _wordmarkDataStatus,
		...wordmarkLinkProps
	} = wordmarkAllProps;

	// Until the theme is read, the head script's class on <html> stands.
	useLayoutEffect(() => {
		if (effective !== null) {
			applyHtmlTheme(effective);
		}
	}, [effective]);

	function dismissHowTo() {
		const result = persist.writeHowToSeen();
		if (!result.ok) {
			setSaveWarning(true);
		}
		setHowTo("closed");
	}

	return (
		// `--tab-bar-height` is the phone tab bar's full height, border and safe
		// area included: the nav takes it, and the Daily board pins its input block
		// above it. 55.5px is the nav's border, padding, icon and label (issue 337).
		<div className="min-h-dvh bg-zinc-50 text-zinc-900 [--page-pad-bottom:6rem] [--tab-bar-height:calc(55.5px_+_env(safe-area-inset-bottom))] dark:bg-zinc-950 dark:text-zinc-100">
			<header className="sticky top-0 z-10 border-b border-zinc-200 bg-zinc-50 [view-transition-name:shell-top] dark:border-zinc-800 dark:bg-zinc-950">
				<div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-4 px-4">
					<a
						{...wordmarkLinkProps}
						className="flex items-center gap-2 text-lg font-bold tracking-tight"
					>
						<span aria-hidden="true" className="grid grid-cols-2 gap-0.5">
							<span className="h-2 w-2 rounded-[2px] bg-zinc-400 dark:bg-zinc-600" />
							<span className="h-2 w-2 rounded-[2px] bg-emerald-500" />
							<span className="h-2 w-2 rounded-[2px] bg-emerald-500" />
							<span className="h-2 w-2 rounded-[2px] bg-zinc-400 dark:bg-zinc-600" />
						</span>
						Portdle
					</a>
					<nav
						aria-label="Main"
						className="fixed inset-x-0 bottom-0 z-10 grid h-(--tab-bar-height) grid-cols-4 border-t border-zinc-200 bg-zinc-50 pb-[env(safe-area-inset-bottom)] [view-transition-name:shell-nav] md:static md:h-auto md:flex md:gap-1 md:border-0 md:bg-transparent md:pb-0 dark:border-zinc-800 dark:bg-zinc-950"
					>
						{NAV.map((item) => {
							const isActive = isKnownPage && onScreen(item, pathname);
							return (
								<Link
									key={item.to}
									to={item.to}
									activeOptions={{ exact: true }}
									activeProps={{}}
									aria-current={isActive ? "page" : undefined}
									className={`flex flex-col items-center gap-0.5 px-3 py-2 text-[11px] font-medium transition-colors md:flex-row md:rounded-full md:px-3 md:py-1.5 md:text-sm ${
										isActive
											? "text-zinc-900 dark:text-zinc-100 md:bg-zinc-200 md:dark:bg-zinc-800"
											: "text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
									}`}
								>
									<span className="md:hidden">
										<NavIcon d={item.icon} />
									</span>
									{item.label}
								</Link>
							);
						})}
					</nav>
					<div className="flex items-center gap-1">
						<button
							type="button"
							aria-label="How to play"
							className={ICON_BUTTON}
							onClick={() => setHowTo("button")}
						>
							<NavIcon d={HELP} />
						</button>
						<button
							type="button"
							aria-label="Toggle color theme"
							className={ICON_BUTTON}
							onClick={() => {
								const next = oppositeTheme(effective ?? "light");
								const result = persist.writeTheme(next);
								if (!result.ok) {
									setSaveWarning(true);
								}
								runViewTransition(["theme"], () => setStoredTheme(next));
							}}
						>
							{effective === "dark" ? <MoonIcon /> : <SunIcon />}
						</button>
						{backend && (
							<AccountMenu
								persist={persist}
								remote={backend.remote}
								sync={backend.sync}
								remount={remount}
								buttonClassName={ICON_BUTTON}
								icon={<NavIcon d={PERSON} />}
							/>
						)}
					</div>
				</div>
			</header>
			<div className="mx-auto max-w-3xl px-4 pt-6 pb-(--page-pad-bottom) md:pb-6 [view-transition-name:screen]">
				<ProgressNotice show={saveWarning} />
				<Outlet />
			</div>
			<HowTo
				open={howTo !== "closed"}
				instant={howTo === "auto"}
				onDismiss={dismissHowTo}
			/>
		</div>
	);
}

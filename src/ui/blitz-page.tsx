import { useLocation, useRouteContext } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	buildRun,
	prependRun,
	reduceBlitz,
	replacesBest,
	startBlitz,
} from "../engine/blitz";
import {
	catalogFor,
	invertedBlurb,
	playableCatalogFor,
} from "../engine/catalog";
import { applyCodexEncounter } from "../engine/codex";
import { digitLength } from "../engine/guess";
import type {
	BlitzBests,
	BlitzBestsKey,
	BlitzMode,
	BlitzRun,
	BlitzState,
	CatalogEntry,
	CodexEncounter,
	DailyCategory,
	Orientation,
} from "../engine/types";
import { DAILY_CATEGORIES } from "../engine/types";
import type { Persist } from "../persist/storage";
import { useAfterFirstRenderEffect } from "./after-first-render";
import { localDate, localTime, SetupBadges } from "./blitz-badges";
import { CATEGORIES, MODES, ORIENTATIONS, Pill } from "./blitz-choices";
import {
	type BlitzSearch,
	type BlitzTab,
	DEFAULT_BLITZ_SEARCH,
} from "./blitz-url";
import { CONTENT_WIDTH } from "./content-width";
import { DigitSubmit } from "./digit-keypad";
import { DigitSlots, type DigitSlotsHandle } from "./digit-slots";
import { defaultGuessMessage, invertedGuessMessage } from "./guess-copy";
import { Leaderboards } from "./leaderboards";
import { ProgressNotice } from "./notice";
import { PageHeading } from "./page-heading";
import { usePullCount } from "./pulled";
import { RoundLog } from "./round-log";
import { LoadStatus, useServerData } from "./server-data";
import { allReady } from "./server-store";
import { Typeahead } from "./typeahead";
import { runViewTransition } from "./view-transition";

const EMPTY_POOL = "Cannot start Blitz: not enough unused answers today.";
const ORIENTATION_ORDER: Orientation[] = ORIENTATIONS.map((item) => item.value);
const MODE_ORDER: BlitzMode[] = MODES.map((item) => item.value);
const PRIMARY_BUTTON =
	"w-full rounded-lg bg-zinc-900 py-3 text-base font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900";
const SECONDARY_BUTTON =
	"w-full rounded-lg border border-zinc-900 py-3 text-base font-semibold text-zinc-900 dark:border-zinc-100 dark:text-zinc-100";

function durationMs(mode: BlitzMode): number | null {
	if (mode === "sprint") {
		return 60_000;
	}
	if (mode === "marathon") {
		return 300_000;
	}
	return null;
}

function formatTime(seconds: number): string {
	const whole = Math.max(0, Math.round(seconds));
	const minutes = Math.floor(whole / 60);
	const secs = String(whole % 60).padStart(2, "0");
	return `${minutes}:${secs}`;
}

// The end reason text. The last-run summary, the end card and its
// announcement all use it, so they cannot disagree.
function endLabel(ended: BlitzRun["ended"]): string {
	return ended === "timeout" ? "Time's up" : "Out of lives";
}

const monotonicNow = () => performance.now();

type BlitzSetup = {
	category: DailyCategory;
	orientation: Orientation;
	mode: BlitzMode;
};

// The setup of the dialog and the picker when there is no last run, and in the
// first render.
const FALLBACK_SETUP: BlitzSetup = {
	category: DEFAULT_BLITZ_SEARCH.category,
	orientation: DEFAULT_BLITZ_SEARCH.orientation,
	mode: DEFAULT_BLITZ_SEARCH.mode,
};

function bestsKey(state: BlitzState): BlitzBestsKey {
	return `${state.category}|${state.orientation}|${state.mode}`;
}

function recordBest(
	persist: Persist,
	state: BlitzState,
): { ok: boolean; newBest: boolean } {
	const key = bestsKey(state);
	const bests = persist.readBlitzBests();
	const best = bests[key];
	const replaces = replacesBest({
		best,
		score: state.score,
		timeToScoreMs: state.timeToScoreMs,
	});
	const newBest = replaces && state.score > 0;
	if (replaces) {
		const result = persist.writeBlitzBests({
			...bests,
			[key]: { score: state.score, timeToScoreMs: state.timeToScoreMs },
		});
		return { ok: result.ok, newBest };
	}
	return { ok: true, newBest };
}

function currentEntry(
	state: BlitzState,
	protocols: CatalogEntry[],
	applications: CatalogEntry[],
): CatalogEntry | undefined {
	return catalogFor(state.category, protocols, applications).find(
		(entry) => entry.id === state.currentId,
	);
}

// Ordered by category (Mixed, Protocols, Applications), then orientation
// (Default, Inverted), then mode (Sprint, Marathon, Survival), per the arena's
// fixed Bests order.
function sortedBests(bests: BlitzBests): Array<{
	category: DailyCategory;
	orientation: Orientation;
	mode: BlitzMode;
	score: number;
}> {
	return Object.entries(bests)
		.map(([key, best]) => {
			const [category, orientation, mode] = key.split("|") as [
				DailyCategory,
				Orientation,
				BlitzMode,
			];
			return { category, orientation, mode, score: best.score };
		})
		.sort((a, b) => {
			const byCategory =
				DAILY_CATEGORIES.indexOf(a.category) -
				DAILY_CATEGORIES.indexOf(b.category);
			if (byCategory !== 0) {
				return byCategory;
			}
			const byOrientation =
				ORIENTATION_ORDER.indexOf(a.orientation) -
				ORIENTATION_ORDER.indexOf(b.orientation);
			if (byOrientation !== 0) {
				return byOrientation;
			}
			return MODE_ORDER.indexOf(a.mode) - MODE_ORDER.indexOf(b.mode);
		});
}

// The title alone (inside the label) is the radio's accessible name; the
// caption sits outside the label as a sibling, wired via aria-describedby, so
// it becomes the accessible description instead of joining the name.
function OrientationCard({
	name,
	checked,
	title,
	caption,
	onChange,
}: {
	name: string;
	checked: boolean;
	title: string;
	caption: string;
	onChange: () => void;
}) {
	const titleId = `${name}-${title.toLowerCase()}-title`;
	const captionId = `${name}-${title.toLowerCase()}-caption`;
	return (
		<label
			className={`block cursor-pointer rounded-lg border px-3 py-2 transition-colors ${
				checked
					? "border-zinc-900 bg-zinc-100 dark:border-zinc-100 dark:bg-zinc-800"
					: "border-zinc-300 dark:border-zinc-700"
			}`}
		>
			<input
				type="radio"
				name={name}
				checked={checked}
				onChange={onChange}
				aria-labelledby={titleId}
				aria-describedby={captionId}
				className="sr-only"
			/>
			<span id={titleId} className="block text-sm font-semibold">
				{title}
			</span>
			<span
				id={captionId}
				className="mt-0.5 block text-xs text-zinc-600 dark:text-zinc-400"
			>
				{caption}
			</span>
		</label>
	);
}

function HeartIcon({ filled, lost }: { filled: boolean; lost: boolean }) {
	const color = filled
		? "text-rose-500 dark:text-rose-400"
		: "text-zinc-300 dark:text-zinc-700";
	return (
		<svg
			aria-hidden="true"
			data-lost={lost || undefined}
			viewBox="0 0 24 24"
			width="22"
			height="22"
			fill={filled ? "currentColor" : "none"}
			stroke="currentColor"
			strokeWidth="1.8"
			className={lost ? `${color} animate-pop` : color}
		>
			<path d="M12 21s-7.5-4.6-10-9.1C.5 8.4 2.4 5 6 5c2 0 3.5 1.2 4.5 2.6C11.5 6.2 13 5 15 5c3.6 0 5.5 3.4 4 6.9C19.5 16.4 12 21 12 21z" />
		</svg>
	);
}

// The heart the last round's miss emptied plays the pop once (issue 326). A
// new run has no rounds and an invalid guess adds none, so neither pops a
// heart; the miss that spends the last life ends the run, and the end card
// takes over.
function Hearts({ run }: { run: BlitzState }) {
	const { lives } = run;
	const lost = run.rounds.at(-1)?.outcome === "miss" ? lives : null;
	return (
		<span
			role="img"
			aria-label={`Lives: ${lives}`}
			className="inline-flex gap-1"
		>
			{[0, 1, 2].map((index) => (
				<HeartIcon key={index} filled={index < lives} lost={index === lost} />
			))}
		</span>
	);
}

function LastRun({ run }: { run: BlitzRun | undefined }) {
	if (!run) {
		return (
			<p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
				No runs yet. Start one and it will show here.
			</p>
		);
	}
	return (
		<div className="mt-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
			<div className="flex items-start justify-between gap-3">
				<div>
					<span className="inline-flex flex-wrap gap-1">
						<SetupBadges
							category={run.category}
							orientation={run.orientation}
							mode={run.mode}
						/>
					</span>
					{/* biome-ignore format: the text nodes of this line decide its pixels in the gate frames */}
					<p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
						{endLabel(run.ended)} ·{" "}
						{localDate(run.endedAt)} {localTime(run.endedAt)}
					</p>
				</div>
				<p className="text-3xl font-bold tabular-nums">Score {run.score}</p>
			</div>
			<details className="mt-3">
				<summary className="cursor-pointer text-sm text-zinc-600 dark:text-zinc-400">
					{`Rounds (${run.rounds.length})`}
				</summary>
				<RoundLog rounds={run.rounds} />
			</details>
		</div>
	);
}

function BestsTable({ bests }: { bests: BlitzBests }) {
	const rows = sortedBests(bests);
	if (rows.length === 0) {
		return null;
	}
	return (
		<section className="mt-8">
			<h2 className="text-sm font-semibold">Bests</h2>
			<table className="mt-2 w-full text-sm">
				<tbody>
					{rows.map((row) => (
						<tr
							key={`${row.category}|${row.orientation}|${row.mode}`}
							className="border-t border-zinc-200 dark:border-zinc-800"
						>
							<td className="py-2">
								<span className="inline-flex flex-wrap gap-1">
									<SetupBadges
										category={row.category}
										orientation={row.orientation}
										mode={row.mode}
									/>
								</span>
							</td>
							<td className="py-2 text-right font-mono font-semibold">
								Score {row.score}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</section>
	);
}

const TABS: Array<{ value: BlitzTab; label: string }> = [
	{ value: "play", label: "Play" },
	{ value: "leaderboards", label: "Leaderboards" },
];

function BlitzTabs({
	tab,
	onChange,
}: {
	tab: BlitzTab;
	onChange: (tab: BlitzTab) => void;
}) {
	function handleKeyDown(event: React.KeyboardEvent, index: number) {
		let next: number;
		if (event.key === "ArrowRight") {
			next = (index + 1) % TABS.length;
		} else if (event.key === "ArrowLeft") {
			next = (index - 1 + TABS.length) % TABS.length;
		} else if (event.key === "Home") {
			next = 0;
		} else if (event.key === "End") {
			next = TABS.length - 1;
		} else {
			return;
		}
		event.preventDefault();
		const target = TABS[next];
		if (target) {
			onChange(target.value);
			document.getElementById(`blitz-tab-${target.value}`)?.focus();
		}
	}
	return (
		<div
			role="tablist"
			aria-label="Blitz view"
			className="mt-4 flex border-b border-zinc-200 dark:border-zinc-800"
		>
			{TABS.map((item, index) => (
				<button
					key={item.value}
					type="button"
					role="tab"
					id={`blitz-tab-${item.value}`}
					aria-selected={tab === item.value}
					aria-controls="blitz-tabpanel"
					tabIndex={tab === item.value ? 0 : -1}
					onClick={() => onChange(item.value)}
					onKeyDown={(event) => handleKeyDown(event, index)}
					className={`-mb-px flex-1 border-b-2 py-2.5 text-center text-sm font-medium transition-colors ${
						tab === item.value
							? "border-zinc-900 text-zinc-900 dark:border-zinc-100 dark:text-zinc-100"
							: "border-transparent text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
					}`}
				>
					{item.label}
				</button>
			))}
		</div>
	);
}

function SetupDialog({
	open,
	category,
	orientation,
	mode,
	poolError,
	onCategoryChange,
	onOrientationChange,
	onModeChange,
	onStart,
	onCancel,
}: {
	open: boolean;
	category: DailyCategory;
	orientation: Orientation;
	mode: BlitzMode;
	poolError: string;
	onCategoryChange: (value: DailyCategory) => void;
	onOrientationChange: (value: Orientation) => void;
	onModeChange: (value: BlitzMode) => void;
	onStart: () => void;
	onCancel: () => void;
}) {
	const dialogRef = useRef<HTMLDialogElement>(null);

	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) {
			return;
		}
		if (open && !dialog.open) {
			dialog.showModal();
		} else if (!open && dialog.open) {
			dialog.close();
		}
	}, [open]);

	useEffect(() => {
		if (!open) {
			return;
		}
		function handleKeyDown(event: KeyboardEvent) {
			if (event.key === "Escape") {
				onCancel();
			}
		}
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [open, onCancel]);

	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: Escape is handled by the document-level listener above; Cancel is the click's keyboard equivalent.
		<dialog
			ref={dialogRef}
			aria-labelledby="blitz-setup-title"
			className="m-auto max-w-sm bg-transparent p-0 backdrop:bg-black/50 dark:backdrop:bg-black/70"
			onClick={(event) => {
				if (event.target === dialogRef.current) {
					onCancel();
				}
			}}
		>
			<div className="w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-zinc-900 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
				<h2 id="blitz-setup-title" className="text-xl font-bold">
					New run
				</h2>
				<fieldset className="mt-4">
					<legend className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
						Daily category
					</legend>
					<div className="mt-2 flex flex-wrap gap-2">
						{CATEGORIES.map((item) => (
							<Pill
								key={item.value}
								name="blitz-category"
								checked={category === item.value}
								label={item.label}
								onChange={() => onCategoryChange(item.value)}
							/>
						))}
					</div>
				</fieldset>
				<fieldset className="mt-4">
					<legend className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
						Orientation
					</legend>
					<div className="mt-2 grid grid-cols-2 gap-2">
						<OrientationCard
							name="blitz-orientation"
							checked={orientation === "default"}
							title="Default"
							caption="See a service, type its port."
							onChange={() => onOrientationChange("default")}
						/>
						<OrientationCard
							name="blitz-orientation"
							checked={orientation === "inverted"}
							title="Inverted"
							caption="See a port, pick the service."
							onChange={() => onOrientationChange("inverted")}
						/>
					</div>
				</fieldset>
				<fieldset className="mt-4">
					<legend className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
						Mode
					</legend>
					<div className="mt-2 flex flex-wrap gap-2">
						{MODES.map((item) => (
							<Pill
								key={item.value}
								name="blitz-mode"
								checked={mode === item.value}
								label={item.label}
								onChange={() => onModeChange(item.value)}
							/>
						))}
					</div>
				</fieldset>
				<button
					type="button"
					className={`mt-6 ${PRIMARY_BUTTON}`}
					onClick={onStart}
				>
					Start
				</button>
				{poolError ? (
					<p
						aria-live="polite"
						className="mt-3 rounded-md bg-rose-100 px-3 py-2 text-sm text-rose-900 dark:bg-rose-900/40 dark:text-rose-200"
					>
						{poolError}
					</p>
				) : null}
				<button
					type="button"
					className="mt-3 w-full rounded-lg py-2 text-sm font-semibold text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
					onClick={onCancel}
				>
					Cancel
				</button>
			</div>
		</dialog>
	);
}

const NO_ENTRIES: CatalogEntry[] = [];

export function BlitzPage({
	search,
	onSearchChange,
}: {
	search: BlitzSearch;
	// Replaces the address with the current search plus the patch.
	onSearchChange: (patch: Partial<BlitzSearch>) => Promise<unknown>;
}) {
	const { persist, backend, random } = useRouteContext({
		from: "__root__",
	});
	// The Play tab waits for the catalog and the current Dailies. A run starts
	// only with both. A retry never reloads a ready read, and only the Daily
	// screen marks the catalog failed, so a run always has its catalog. The
	// Leaderboards tab needs neither.
	const { catalog, dailies } = useServerData();
	const data = allReady(catalog, dailies);
	const [loadedCatalog, loadedDailies] =
		data.status === "ready" ? data.value : [];
	const protocols = loadedCatalog?.protocols ?? NO_ENTRIES;
	const applications = loadedCatalog?.applications ?? NO_ENTRIES;
	const dailyIds = loadedDailies ? Object.values(loadedDailies.entryIds) : [];
	// The dialog and the Leaderboards picker start on the fixed fallback in the
	// first render; right after it (once, at mount) they take the last run's
	// setup, when there is a last run.
	const [category, setCategory] = useState(FALLBACK_SETUP.category);
	const [orientation, setOrientation] = useState(FALLBACK_SETUP.orientation);
	const [mode, setMode] = useState(FALLBACK_SETUP.mode);
	const [dialogOpen, setDialogOpen] = useState(false);
	const [run, setRun] = useState<BlitzState | null>(null);
	const [digits, setDigits] = useState("");
	const [message, setMessage] = useState("");
	const [poolError, setPoolError] = useState("");
	const [saveWarning, setSaveWarning] = useState(false);
	const [deadline, setDeadline] = useState<number | null>(null);
	const [remaining, setRemaining] = useState<number | null>(null);
	const [shakeKey, setShakeKey] = useState(0);
	const slotsRef = useRef<DigitSlotsHandle>(null);
	const [newBest, setNewBest] = useState(false);
	// The end card's screen-reader announcement. It stays empty until the end
	// card has mounted, so the live region announces the text once it is set.
	const [announcement, setAnnouncement] = useState("");
	const { tab } = search;
	// The Bests and the last run are read in render, so a pull that changes
	// them only needs a new render.
	usePullCount(
		(change) => change.kind === "blitzBests" || change.kind === "blitzRuns",
	);
	// The tab and the Leaderboards picker live in the address, so they survive a
	// tab change, a reload and a shared link. A change of the address made here
	// is not a navigation of the player: the end card stays (see below).
	const ownNavigation = useRef(false);
	const updateSearch = useCallback(
		(patch: Partial<BlitzSearch>) => {
			ownNavigation.current = true;
			void onSearchChange(patch).finally(() => {
				ownNavigation.current = false;
			});
		},
		[onSearchChange],
	);
	// The bare Blitz address starts the picker on the last run's setup.
	const addressSearch = useLocation({ select: (l) => l.searchStr });
	useAfterFirstRenderEffect(() => {
		const lastRun = persist.readBlitzRuns()[0];
		if (!lastRun) {
			return;
		}
		const setup = {
			category: lastRun.category,
			orientation: lastRun.orientation,
			mode: lastRun.mode,
		};
		setCategory(setup.category);
		setOrientation(setup.orientation);
		setMode(setup.mode);
		// The router drops default values from the address, so a held filter
		// cannot be told from a default one. Any search at all is a chosen board
		// (a shared address or a reload); only the bare address takes the setup.
		if (addressSearch === "") {
			updateSearch(setup);
		}
	});

	const ended = run?.ended ?? null;
	// Every navigation, even a tap on the link already showing, gets a new
	// location key (`__TSR_key`; the nav tap tests cover it); a new key while
	// the end card shows leaves it.
	const locationKey = useLocation({ select: (l) => l.state.__TSR_key });
	const lastLocationKey = useRef(locationKey);

	useEffect(() => {
		if (deadline === null) {
			return;
		}
		const endsAt = deadline;
		let expired = false;
		function expire() {
			if (expired) {
				return;
			}
			expired = true;
			runViewTransition(["phase"], () => {
				setRun((current) => {
					if (!current || current.ended) {
						return current;
					}
					return reduceBlitz({
						state: current,
						event: { type: "timeout" },
						protocols,
						applications,
						rng: random,
						now: monotonicNow,
					}).state;
				});
			});
		}
		function tick() {
			const now = Date.now();
			if (now >= endsAt) {
				expire();
				return;
			}
			setRemaining(Math.max(0, Math.ceil((endsAt - now) / 1000)));
		}
		tick();
		const interval = window.setInterval(tick, 100);
		const timeout = window.setTimeout(expire, Math.max(0, endsAt - Date.now()));
		return () => {
			window.clearInterval(interval);
			window.clearTimeout(timeout);
		};
	}, [deadline, protocols, applications, random]);

	useEffect(() => {
		if (!run?.ended) {
			return;
		}
		const runRecord = buildRun({
			state: run,
			clock: () => new Date().toISOString(),
		});
		const runsResult = persist.writeBlitzRuns(
			prependRun(persist.readBlitzRuns(), runRecord),
		);
		const bestResult = recordBest(persist, run);
		setNewBest(bestResult.newBest);
		setAnnouncement(
			`${endLabel(run.ended)}. Score ${run.score}.${bestResult.newBest ? " New best." : ""}`,
		);
		updateSearch({
			category: run.category,
			orientation: run.orientation,
			mode: run.mode,
		});
		if (!runsResult.ok || !bestResult.ok) {
			setSaveWarning(true);
		}
	}, [persist, run, updateSearch]);

	// Returns false when the pool is empty; the setup dialog shows why.
	function startRun(setup: BlitzSetup): boolean {
		const started = startBlitz({
			...setup,
			dailyIds,
			protocols,
			applications,
			rng: random,
			now: monotonicNow,
		});
		if ("error" in started) {
			setPoolError(EMPTY_POOL);
			return false;
		}
		runViewTransition(["phase"], () => {
			setPoolError("");
			setMessage("");
			setDigits("");
			setShakeKey(0);
			setNewBest(false);
			setAnnouncement("");
			setRun(started);
			setDialogOpen(false);
			const ms = durationMs(setup.mode);
			if (ms === null) {
				setDeadline(null);
				setRemaining(null);
			} else {
				setDeadline(Date.now() + ms);
				setRemaining(ms / 1000);
			}
		});
		return true;
	}

	function start() {
		startRun({ category, orientation, mode });
	}

	function closeDialog() {
		setDialogOpen(false);
		setPoolError("");
	}

	function recordEncounters(encounters: CodexEncounter[]): { ok: boolean } {
		const next = encounters.reduce(
			(map, encounter) => applyCodexEncounter(map, encounter),
			persist.readCodex(),
		);
		return persist.writeCodex(next);
	}

	function encountersFor(
		result: ReturnType<typeof reduceBlitz>,
		promptId: string,
	): CodexEncounter[] {
		if (
			result.guess &&
			result.guess.status !== "invalid" &&
			result.guess.status !== "duplicate"
		) {
			if (result.guess.status === "correct") {
				return [{ state: "correct", id: promptId }];
			}
			const encounters: CodexEncounter[] = [{ state: "missed", id: promptId }];
			if (result.guess.identified) {
				encounters.push({
					state: "identified",
					id: result.guess.identified.id,
				});
			}
			return encounters;
		}
		if (result.inverted && result.inverted.status !== "duplicate") {
			if (result.inverted.status === "correct") {
				return [{ state: "correct", id: promptId }];
			}
			return [
				{ state: "missed", id: promptId },
				{ state: "identified", id: result.inverted.identified.id },
			];
		}
		return [];
	}

	function applyResult(
		result: ReturnType<typeof reduceBlitz>,
		promptId: string,
	) {
		if (
			result.guess?.status === "invalid" ||
			result.guess?.status === "duplicate"
		) {
			setMessage(defaultGuessMessage(result.guess));
			setShakeKey((key) => key + 1);
			return;
		}
		if (result.inverted?.status === "duplicate") {
			setMessage(invertedGuessMessage(result.inverted));
			return;
		}
		const encounters = encountersFor(result, promptId);
		if (encounters.length > 0 && !recordEncounters(encounters).ok) {
			setSaveWarning(true);
		}
		function commit() {
			setDigits("");
			if (result.inverted) {
				setMessage(invertedGuessMessage(result.inverted));
			} else {
				setMessage(result.guess ? defaultGuessMessage(result.guess) : "");
			}
			setRun(result.state);
		}
		if (result.state.ended !== null) {
			runViewTransition(["phase"], commit);
		} else {
			commit();
		}
	}

	function submitGuess() {
		if (!run || run.ended) {
			return;
		}
		const promptId = run.currentId;
		applyResult(
			reduceBlitz({
				state: run,
				event: { type: "default-guess", digits },
				protocols,
				applications,
				rng: random,
				now: monotonicNow,
			}),
			promptId,
		);
	}

	function submitInverted(id: string) {
		if (!run || run.ended) {
			return;
		}
		const promptId = run.currentId;
		applyResult(
			reduceBlitz({
				state: run,
				event: { type: "inverted-guess", id },
				protocols,
				applications,
				rng: random,
				now: monotonicNow,
			}),
			promptId,
		);
	}

	// The pool error is already empty here: a run starts only after a start
	// that clears it. A failed Retry sets it first and opens the dialog.
	function playAgain(openSetup = false) {
		runViewTransition(["phase"], () => {
			setRun(null);
			setDigits("");
			setMessage("");
			setDeadline(null);
			setRemaining(null);
			setNewBest(false);
			setAnnouncement("");
			setDialogOpen(openSetup);
		});
	}

	function retry() {
		if (!run) {
			return;
		}
		const setup: BlitzSetup = {
			category: run.category,
			orientation: run.orientation,
			mode: run.mode,
		};
		setCategory(setup.category);
		setOrientation(setup.orientation);
		setMode(setup.mode);
		if (!startRun(setup)) {
			playAgain(true);
		}
	}

	// No dependency array on purpose: it must read the current `ended` and
	// `playAgain`, and the ref guard makes a run without a key change a no-op.
	useEffect(() => {
		if (locationKey === lastLocationKey.current) {
			return;
		}
		lastLocationKey.current = locationKey;
		if (ownNavigation.current) {
			return;
		}
		if (ended) {
			playAgain();
		}
	});

	function changeTab(next: BlitzTab) {
		if (next !== tab) {
			updateSearch({ tab: next });
		}
	}

	if (!run) {
		// The runs and the Bests are read only in the ready state, never in the
		// first render of the app.
		const arena =
			data.status === "ready" ? (
				<>
					<button
						type="button"
						className={`mt-4 ${PRIMARY_BUTTON}`}
						onClick={() => setDialogOpen(true)}
					>
						New run
					</button>
					<section className="mt-8">
						<h2 className="text-sm font-semibold">Last run</h2>
						<LastRun run={persist.readBlitzRuns()[0]} />
					</section>
					<BestsTable bests={persist.readBlitzBests()} />
				</>
			) : (
				<LoadStatus state={data.status} />
			);
		return (
			<>
				<main className={`${CONTENT_WIDTH} pb-6`}>
					<PageHeading>Blitz</PageHeading>
					<ProgressNotice show={saveWarning} />
					{backend ? (
						<>
							<BlitzTabs tab={tab} onChange={changeTab} />
							<div
								role="tabpanel"
								id="blitz-tabpanel"
								aria-labelledby={`blitz-tab-${tab}`}
								className="[view-transition-name:switcher-content]"
							>
								{tab === "play" ? (
									arena
								) : (
									<Leaderboards
										remote={backend.remote}
										sync={backend.sync}
										picker={search}
										onPickerChange={updateSearch}
									/>
								)}
							</div>
						</>
					) : (
						arena
					)}
				</main>
				<SetupDialog
					open={dialogOpen}
					category={category}
					orientation={orientation}
					mode={mode}
					poolError={poolError}
					onCategoryChange={setCategory}
					onOrientationChange={setOrientation}
					onModeChange={setMode}
					onStart={start}
					onCancel={closeDialog}
				/>
			</>
		);
	}

	if (ended) {
		const key = bestsKey(run);
		const best = persist.readBlitzBests()[key];
		const displayBest =
			best === undefined ? run.score : Math.max(best.score, run.score);
		return (
			<main className={`${CONTENT_WIDTH} pb-6 text-center`}>
				<PageHeading>Blitz</PageHeading>
				<ProgressNotice show={saveWarning} />
				<p className="mt-6 text-lg font-medium text-zinc-700 dark:text-zinc-300">
					{endLabel(ended)}
				</p>
				<p className="mt-2 text-5xl font-bold tabular-nums">
					Score {run.score}
				</p>
				<p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
					{`Best ${displayBest}`}
				</p>
				{newBest ? (
					<span className="mt-2 inline-block rounded-full bg-emerald-100 px-3 py-1 text-sm font-medium text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
						New best
					</span>
				) : null}
				<p aria-live="polite" className="sr-only">
					{announcement}
				</p>
				<div className="mt-4 grid grid-cols-2 gap-3">
					<button type="button" className={PRIMARY_BUTTON} onClick={retry}>
						Retry
					</button>
					<button
						type="button"
						className={SECONDARY_BUTTON}
						onClick={() => playAgain()}
					>
						Play again
					</button>
				</div>
				<h2 className="mt-6 text-sm font-semibold">
					{`Rounds (${run.rounds.length})`}
				</h2>
				<RoundLog rounds={run.rounds} />
			</main>
		);
	}

	const puzzle = currentEntry(run, protocols, applications);
	if (!puzzle) {
		return (
			<main className={`${CONTENT_WIDTH} pb-6`}>
				<PageHeading>Blitz</PageHeading>
			</main>
		);
	}

	const inverted = run.orientation === "inverted";
	const categoryCatalog = playableCatalogFor(
		run.category,
		protocols,
		applications,
	);
	const blurb = inverted ? invertedBlurb(puzzle, categoryCatalog) : null;

	return (
		<main className={`${CONTENT_WIDTH} pb-6`}>
			<ProgressNotice show={saveWarning} />
			<div className="mt-4 flex items-center justify-between gap-4">
				<Hearts run={run} />
				<p className="text-sm font-medium">{`Round ${run.rounds.length + 1}`}</p>
				<p className="text-sm font-medium">Score {run.score}</p>
				{remaining !== null ? (
					<span className="font-mono text-sm text-zinc-700 dark:text-zinc-300">
						{formatTime(remaining)}
					</span>
				) : null}
			</div>
			<h1 className="mt-6 text-center text-3xl font-bold tracking-tight">
				{inverted ? String(puzzle.port) : puzzle.name}
			</h1>
			{blurb ? (
				<p className="mt-1 text-center text-sm text-zinc-600 dark:text-zinc-400">
					{blurb}
				</p>
			) : null}
			<div className="mt-6">
				{inverted ? (
					<Typeahead catalog={categoryCatalog} onSubmit={submitInverted} />
				) : (
					<>
						<div className="flex justify-center">
							<DigitSlots
								length={digitLength(puzzle.port)}
								value={digits}
								disabled={false}
								onChange={setDigits}
								onSubmit={submitGuess}
								shakeKey={shakeKey}
								ref={slotsRef}
							/>
						</div>
						<DigitSubmit
							slots={slotsRef}
							onSubmit={submitGuess}
							buttonClassName={`mt-3 ${PRIMARY_BUTTON}`}
						/>
					</>
				)}
			</div>
			<p
				aria-live="polite"
				className="mt-3 min-h-5 text-center text-sm text-zinc-600 dark:text-zinc-400"
			>
				{message}
			</p>
			<RoundLog rounds={run.rounds.slice(-3).reverse()} />
		</main>
	);
}

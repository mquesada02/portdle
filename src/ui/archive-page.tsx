import { Link, useRouteContext } from "@tanstack/react-router";
import { type ReactNode, useEffect, useMemo } from "react";
import { archiveRows, boardEntryId, dailyResult } from "../engine/archive";
import { entryById } from "../engine/catalog";
import { isDailyCategory } from "../engine/types";
import { isValidUtcDate } from "../engine/utc";
import { CONTENT_WIDTH } from "./content-width";
import { DailyBoard, DailyLoading, MissingPuzzle } from "./daily-page";
import { DailyGroupList, DailyRowLink } from "./daily-row";
import { boardCanonical } from "./head";
import { PageHeading } from "./page-heading";
import { usePullCount } from "./pulled";
import { useScheduleReads } from "./schedule-rows";
import { LoadStatus } from "./server-data";
import { BOARD_CANONICAL_ATTRIBUTE } from "./sync-head";

const HEADING_ID = "archive-heading";

function BackLink() {
	return (
		<p className="mt-3 text-sm">
			<Link to="/archive" className="underline">
				Back to the Archive
			</Link>
		</p>
	);
}

export function ArchivePage() {
	const { persist } = useRouteContext({ from: "__root__" });
	const { data, retry } = useScheduleReads();
	const [, current, schedule] = data.status === "ready" ? data.value : [];
	// Counts the pulls that changed a Daily, so the results are read again.
	const pulls = usePullCount((change) => change.kind === "daily");
	// Every row's saved result is read once per load and after each such pull,
	// not on every render.
	// biome-ignore lint/correctness/useExhaustiveDependencies: `pulls` re-runs the read after a pull.
	const rows = useMemo(
		() =>
			current && schedule
				? archiveRows(schedule, current.today).map((row) => {
						const record = persist.readDaily(row.category, row.date);
						return { ...row, result: record && dailyResult(record) };
					})
				: [],
		[persist, current, schedule, pulls],
	);
	return (
		<main className={`${CONTENT_WIDTH} pb-6`}>
			<PageHeading id={HEADING_ID}>Archive</PageHeading>
			{data.status === "ready" ? (
				<DailyGroupList
					rows={rows}
					idPrefix="archive-date"
					labelledBy={HEADING_ID}
					renderRow={({ category, date, result }) => (
						<DailyRowLink category={category} date={date} result={result} />
					)}
				/>
			) : (
				<LoadStatus state={data.status} onRetry={retry} />
			)}
		</main>
	);
}

function NoDaily({ top }: { top: ReactNode }) {
	return (
		<main className={`${CONTENT_WIDTH} pb-6`}>
			{top}
			<p className="mt-8 text-center text-sm [view-transition-name:switcher-content]">
				No Daily on this day.
			</p>
		</main>
	);
}

// While a well-formed board address is shown (a Daily category and a valid UTC
// date; the Schedule is not consulted), the head holds the board's canonical
// link. It is added after the first render, so the frame is the same for every
// board.
function useBoardCanonical(category: string, date: string) {
	useEffect(() => {
		if (!isDailyCategory(category) || !isValidUtcDate(date)) {
			return;
		}
		const link = document.createElement("link");
		link.rel = "canonical";
		link.href = boardCanonical({ category, date });
		link.setAttribute(BOARD_CANONICAL_ATTRIBUTE, "");
		document.head.append(link);
		return () => link.remove();
	}, [category, date]);
}

export function ArchiveBoardPage({
	category,
	date,
}: {
	category: string;
	date: string;
}) {
	useBoardCanonical(category, date);
	const { data, retry } = useScheduleReads();
	const top = <BackLink />;
	if (data.status !== "ready") {
		return <DailyLoading top={top} state={data.status} onRetry={retry} />;
	}
	const [{ protocols, applications }, current, schedule] = data.value;
	if (!isDailyCategory(category) || !isValidUtcDate(date)) {
		return <NoDaily top={top} />;
	}
	const entryId = boardEntryId(schedule, category, date, current.today);
	if (entryId === null) {
		return <NoDaily top={top} />;
	}
	const puzzle = entryById(protocols, applications, entryId);
	if (!puzzle) {
		return <MissingPuzzle top={top} />;
	}
	return (
		<DailyBoard
			key={`${category}|${date}`}
			top={top}
			category={category}
			puzzle={puzzle}
			protocols={protocols}
			applications={applications}
			date={date}
			serverToday={current.today}
		/>
	);
}

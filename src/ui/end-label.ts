import type { BlitzRun } from "../engine/types";

// The end reason text. The Blitz last-run summary, end card and
// announcement, and the History page all use it, so they cannot disagree.
export function endLabel(ended: BlitzRun["ended"]): string {
	return ended === "timeout" ? "Time's up" : "Out of lives";
}

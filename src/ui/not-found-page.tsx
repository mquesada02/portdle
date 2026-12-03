import { Link } from "@tanstack/react-router";
import { CONTENT_WIDTH } from "./content-width";
import { PageHeading } from "./page-heading";

// The router's not-found handling renders this inside the shell, for every
// address that no route matches.
export function NotFoundPage() {
	return (
		<main className={`${CONTENT_WIDTH} pb-6`}>
			<PageHeading>Page not found</PageHeading>
			<p className="mt-2 text-zinc-600 dark:text-zinc-400">
				This page does not exist.
			</p>
			<Link
				to="/"
				className="mt-4 inline-block font-medium underline underline-offset-2"
			>
				Go to today&apos;s Daily
			</Link>
		</main>
	);
}

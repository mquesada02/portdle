import { Link } from "@tanstack/react-router";
import { PageHeading } from "./page-heading";

// The router's not-found handling renders this inside the shell, for every
// address that no route matches.
export function NotFoundPage() {
	return (
		<main className="mx-auto w-full max-w-md px-4 pb-6 sm:max-w-lg">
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

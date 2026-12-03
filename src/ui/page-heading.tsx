import type { ReactNode } from "react";

export function PageHeading({
	id,
	children,
}: {
	id?: string;
	children: ReactNode;
}) {
	return (
		<h1 id={id} className="text-2xl font-bold tracking-tight">
			{children}
		</h1>
	);
}

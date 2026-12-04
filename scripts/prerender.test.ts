import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import type { Head } from "../src/ui/head";
import { copyIndexHtmlTo404 } from "./copy-index-html-to-404";
import { createPagesServer, MANIFEST_FILE } from "./pages-server";
import {
	AUTHOR_TAG,
	fileOf,
	homeJsonLd,
	prerender,
	sitemapXml,
	verifyBuild,
} from "./prerender";

const TEMPLATE =
	'<!doctype html><html><head><meta charset="UTF-8" /><title>Portdle</title><meta name="author" content="mquesada02" /></head><body><div id="root"></div></body></html>';
const PRIVACY =
	'<html><head><meta name="description" content="p" /><link rel="canonical" href="https://x/privacy" /></head></html>';

const HEAD: Record<string, Head> = {
	"/": { title: "Home", description: "The home.", canonical: "https://x/" },
	"/history/blitz": {
		title: "Blitz <history> & more",
		description: 'Say "hi".',
		canonical: "https://x/history/blitz",
	},
	"/archive/board": {
		title: "Board",
		description: "A board.",
		canonical: null,
	},
};
const ROUTES = ["/", "/history/blitz", "/archive/board"];

const dirs: string[] = [];
function folder(): string {
	const dir = mkdtempSync(join(tmpdir(), "portdle-prerender-"));
	dirs.push(dir);
	writeFileSync(join(dir, "index.html"), TEMPLATE);
	writeFileSync(join(dir, "privacy.html"), PRIVACY);
	return dir;
}
afterEach(() => {
	for (const dir of dirs.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

const render = (path: string) => `<main>${path}</main>`;

function written(dir: string, file: string): string {
	return readFileSync(join(dir, file), "utf8");
}

test("fileOf maps a route to its file", () => {
	expect(fileOf("/")).toBe("index.html");
	expect(fileOf("/protocols")).toBe("protocols.html");
	expect(fileOf("/history/blitz")).toBe("history/blitz.html");
	expect(fileOf("/archive/board")).toBe("archive/board.html");
});

test("prerender writes each route's file with its markup and head tags", async () => {
	const dir = folder();
	await prerender({ outDir: dir, routes: ROUTES, head: HEAD, render });
	const home = written(dir, "index.html");
	expect(home).toContain('<div id="root"><main>/</main></div>');
	expect(home).toContain("<title>Home</title>");
	expect(home).toContain('<meta name="description" content="The home." />');
	expect(home).toContain('<link rel="canonical" href="https://x/" />');
	expect(home).not.toContain("<title>Portdle</title>");
	expect(written(dir, "history/blitz.html")).toContain(
		'<link rel="canonical" href="https://x/history/blitz" />',
	);
});

test("prerender escapes the head texts", async () => {
	const dir = folder();
	await prerender({ outDir: dir, routes: ROUTES, head: HEAD, render });
	const html = written(dir, "history/blitz.html");
	expect(html).toContain("<title>Blitz &lt;history&gt; &amp; more</title>");
	expect(html).toContain('content="Say &quot;hi&quot;."');
});

test("the board file has no canonical link and renders with a valid query", async () => {
	const dir = folder();
	await prerender({ outDir: dir, routes: ROUTES, head: HEAD, render });
	const html = written(dir, "archive/board.html");
	expect(html).not.toContain("canonical");
	expect(html).toContain(
		"<main>/archive/board?category=mixed&date=2026-10-09</main>",
	);
});

test("prerender writes the manifest with the routes, and does not change the markup of a function replacer", async () => {
	const dir = folder();
	await prerender({
		outDir: dir,
		routes: ROUTES,
		head: HEAD,
		render: () => "$& $1",
	});
	expect(JSON.parse(written(dir, MANIFEST_FILE))).toEqual({ routes: ROUTES });
	expect(written(dir, "index.html")).toContain('<div id="root">$& $1</div>');
});

test("a route with no head entry throws and writes no file", async () => {
	const dir = folder();
	await expect(
		prerender({
			outDir: dir,
			routes: ["/", "/missing"],
			head: HEAD,
			render,
		}),
	).rejects.toThrow("/missing");
	expect(existsSync(join(dir, MANIFEST_FILE))).toBe(false);
	expect(written(dir, "index.html")).toBe(TEMPLATE);
});

test("a template with no empty root or no title throws", async () => {
	const dir = folder();
	writeFileSync(join(dir, "index.html"), "<html><title>x</title></html>");
	await expect(
		prerender({ outDir: dir, routes: ["/"], head: HEAD, render }),
	).rejects.toThrow("root");
	writeFileSync(join(dir, "index.html"), '<div id="root"></div>');
	await expect(
		prerender({ outDir: dir, routes: ["/"], head: HEAD, render }),
	).rejects.toThrow("title");
});

async function prerendered(): Promise<string> {
	const dir = folder();
	copyIndexHtmlTo404(dir);
	await prerender({ outDir: dir, routes: ROUTES, head: HEAD, render });
	return dir;
}

test("verifyBuild passes on a prerendered folder", async () => {
	const dir = await prerendered();
	expect(() =>
		verifyBuild({ outDir: dir, routes: ROUTES, head: HEAD }),
	).not.toThrow();
});

test("verifyBuild names a route with no head entry", async () => {
	const dir = await prerendered();
	expect(() =>
		verifyBuild({ outDir: dir, routes: [...ROUTES, "/new"], head: HEAD }),
	).toThrow("/new: no head entry");
});

test("verifyBuild names a route with no file", async () => {
	const dir = await prerendered();
	rmSync(join(dir, "history/blitz.html"));
	expect(() =>
		verifyBuild({ outDir: dir, routes: ROUTES, head: HEAD }),
	).toThrow("history/blitz.html");
});

test("verifyBuild does not check a route that is not in the list", async () => {
	const dir = await prerendered();
	rmSync(join(dir, "history/blitz.html"));
	expect(() =>
		verifyBuild({
			outDir: dir,
			routes: ["/", "/archive/board"],
			head: HEAD,
		}),
	).not.toThrow();
});

test("verifyBuild fails on a file with another title or a missing description", async () => {
	const dir = await prerendered();
	writeFileSync(join(dir, "index.html"), TEMPLATE);
	expect(() => verifyBuild({ outDir: dir, routes: ["/"], head: HEAD })).toThrow(
		"missing <title>Home</title>",
	);
});

test("verifyBuild fails on a missing manifest, a 404.html with markup and a bare privacy.html", async () => {
	const dir = await prerendered();
	rmSync(join(dir, MANIFEST_FILE));
	writeFileSync(join(dir, "404.html"), written(dir, "index.html"));
	writeFileSync(join(dir, "privacy.html"), "<html></html>");
	let message = "";
	try {
		verifyBuild({ outDir: dir, routes: ROUTES, head: HEAD });
	} catch (error) {
		message = String(error);
	}
	expect(message).toContain(`no ${MANIFEST_FILE}`);
	expect(message).toContain("404.html: #root is not empty");
	expect(message).toContain("404.html: no board redirect script");
	expect(message).toContain("privacy.html: no meta description");
	expect(message).toContain("privacy.html: no canonical link");
});

test("sitemapXml lists each non-null canonical once, in head-table order, and no board URL", () => {
	const entry = (canonical: string | null): Head => ({
		title: "t",
		description: "d",
		canonical,
	});
	// The table order is not the sorted order, and a null entry sits between
	// two others.
	const table = {
		"/z": entry("https://x/z"),
		"/board": entry(null),
		"/a": entry("https://x/a?b=1&c=2"),
	};
	expect(sitemapXml(table)).toBe(
		'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>https://x/z</loc></url>\n<url><loc>https://x/a?b=1&amp;c=2</loc></url>\n</urlset>\n',
	);
});

test("prerender writes the sitemap of the head table", async () => {
	const dir = folder();
	await prerender({ outDir: dir, routes: ROUTES, head: HEAD, render });
	expect(written(dir, "sitemap.xml")).toBe(sitemapXml(HEAD));
});

test("only the home page has the JSON-LD script, and it parses to the WebSite and VideoGame graph", async () => {
	const dir = await prerendered();
	const pattern = /<script type="application\/ld\+json">(.*?)<\/script>/;
	for (const file of ["history/blitz.html", "archive/board.html", "404.html"]) {
		expect(written(dir, file)).not.toContain("ld+json");
	}
	const match = pattern.exec(written(dir, "index.html"));
	expect(match).not.toBeNull();
	expect(JSON.parse(match?.[1] ?? "")).toEqual({
		"@context": "https://schema.org",
		"@graph": [
			{ "@type": "WebSite", name: "Portdle", url: "https://x/" },
			{
				"@type": "VideoGame",
				name: "Portdle",
				url: "https://x/",
				description: "The home.",
				genre: "Puzzle",
				gamePlatform: "Web browser",
				applicationCategory: "Game",
				operatingSystem: "Any",
				isAccessibleForFree: true,
				author: {
					"@type": "Person",
					name: "mquesada02",
					url: "https://github.com/mquesada02",
				},
			},
		],
	});
});

test("homeJsonLd escapes < so no text closes the script element", () => {
	const script = homeJsonLd({
		title: "t",
		description: "a </script><b> c",
		canonical: "https://x/",
	});
	expect(script.match(/</g)).toHaveLength(2);
	expect(script).toContain("\\u003c/script>");
});

test.each(["history/blitz.html", "404.html"])(
	"verifyBuild fails on %s without the author tag",
	async (file) => {
		const dir = await prerendered();
		writeFileSync(join(dir, file), written(dir, file).replace(AUTHOR_TAG, ""));
		expect(() =>
			verifyBuild({ outDir: dir, routes: ROUTES, head: HEAD }),
		).toThrow(`${file}: missing ${AUTHOR_TAG}`);
	},
);

test("verifyBuild fails on a JSON-LD script outside the home page or a missing one on it", async () => {
	const dir = await prerendered();
	const script = homeJsonLd(HEAD["/"] as Head);
	writeFileSync(
		join(dir, "history/blitz.html"),
		written(dir, "history/blitz.html").replace("</head>", `${script}</head>`),
	);
	writeFileSync(
		join(dir, "index.html"),
		written(dir, "index.html").replace(script, ""),
	);
	let message = "";
	try {
		verifyBuild({ outDir: dir, routes: ROUTES, head: HEAD });
	} catch (error) {
		message = String(error);
	}
	expect(message).toContain("history/blitz.html: has 1 JSON-LD scripts");
	expect(message).toContain("index.html: has 0 JSON-LD scripts");
});

test("verifyBuild fails on a < that the JSON-LD text does not escape", async () => {
	const dir = await prerendered();
	const script = homeJsonLd(HEAD["/"] as Head);
	writeFileSync(
		join(dir, "index.html"),
		written(dir, "index.html").replace(
			script,
			script.replace("The home.", "a<b"),
		),
	);
	expect(() => verifyBuild({ outDir: dir, routes: ["/"], head: HEAD })).toThrow(
		"index.html: JSON-LD has an unescaped <",
	);
});

test("verifyBuild fails on a missing sitemap", async () => {
	const dir = await prerendered();
	rmSync(join(dir, "sitemap.xml"));
	expect(() =>
		verifyBuild({ outDir: dir, routes: ROUTES, head: HEAD }),
	).toThrow("sitemap.xml: missing or not the head table's sitemap");
});

test("verifyBuild fails on a sitemap that is not the head table's", async () => {
	const dir = await prerendered();
	writeFileSync(join(dir, "sitemap.xml"), "<urlset></urlset>");
	expect(() =>
		verifyBuild({ outDir: dir, routes: ROUTES, head: HEAD }),
	).toThrow("sitemap.xml: missing or not the head table's sitemap");
});

test("the Pages-like server serves each page route with its markup, and an unknown path with 404.html", async () => {
	const dir = await prerendered();
	const server = createPagesServer(dir, "/portdle/");
	await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
	try {
		const { port } = server.address() as AddressInfo;
		const get = async (path: string) => {
			const response = await fetch(`http://127.0.0.1:${port}${path}`);
			return { status: response.status, body: await response.text() };
		};
		const cases: [string, string, string][] = [
			["/portdle/", "<main>/</main>", "<title>Home</title>"],
			[
				"/portdle/history/blitz",
				"<main>/history/blitz</main>",
				"<title>Blitz &lt;history&gt; &amp; more</title>",
			],
			[
				"/portdle/archive/board?category=mixed&date=2026-10-09",
				"<main>/archive/board?category=mixed&date=2026-10-09</main>",
				"<title>Board</title>",
			],
		];
		for (const [path, markup, title] of cases) {
			const { status, body } = await get(path);
			expect(status).toBe(200);
			expect(body).toContain(markup);
			expect(body).toContain(title);
		}
		const unknown = await get("/portdle/nowhere");
		expect(unknown.status).toBe(404);
		expect(unknown.body).toBe(written(dir, "404.html"));
	} finally {
		await new Promise((done) => server.close(done));
	}
});

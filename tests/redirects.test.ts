import test from "node:test"
import assert from "node:assert/strict"
import {
  brokenLinks,
  DocsError,
  duplicateAnchors,
  editionRoute,
  hostRedirects,
  redirectHtml,
  removedRoutes,
  resolveRedirects,
  scopeRootRedirects,
  type Document,
} from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import { projectRedirects } from "@docs-sdk-dev/node/internal/project"
import { compileMarkdown, headingSlug } from "../packages/core/src/markdown.ts"

const routes = ["/guide/getting-started/", "/components/disclosure/"]
const fails = (redirects: unknown[], pattern: RegExp) =>
  assert.throws(
    () => resolveRedirects(redirects as never, routes),
    (error: unknown) =>
      error instanceof DocsError &&
      error.code === "DOCS_REDIRECT_INVALID" &&
      pattern.test(error.message),
  )

test("redirects normalize to route form and sort; targets may carry a fragment or leave the site", () => {
  assert.deepEqual(
    resolveRedirects(
      [
        { from: "/start", to: "/guide/getting-started/#install" },
        { from: "/a/old/", to: "https://example.com/docs" },
        { from: "/q", to: "/components/disclosure/?tab=props" },
      ],
      routes,
    ),
    [
      { from: "/a/old/", to: "https://example.com/docs" },
      { from: "/q/", to: "/components/disclosure/?tab=props" },
      { from: "/start/", to: "/guide/getting-started/#install" },
    ],
  )
})

test("a redirect may not hide a page, repeat, escape the site or point at a missing route", () => {
  fails([{ from: "/guide/getting-started", to: "/components/disclosure/" }], /would hide the page/)
  fails(
    [
      { from: "/x", to: routes[0] },
      { from: "/x/", to: routes[1] },
    ],
    /Two redirects start from \/x\//,
  )
  for (const from of ["x", "/", "/a?b", "/a#b", "/a/../b", "//host/a", "/a b"])
    fails([{ from, to: routes[0] }], /must be a site path/)
  fails([{ from: "/old", to: "/guide/missing/" }], /does not publish/)
  fails([{ from: "/old", to: "https://" }], /not a valid URL/)
  fails([{ from: "/old" }], /needs a target/)
})

test("directory indexes retain edited links and old edition aliases", () => {
  const documents: Document[] = [
    {
      identity: { scope: "guide", id: "home", dimensions: { locale: "en" } },
      route: "/guide/",
      placementRoute: "/guide/",
      legacyIndex: true,
      key: "guide/home",
      title: "Guide",
      provenance: [],
      sections: [],
      mode: "markdown",
      omitted: [],
    },
  ]
  const aliases = projectRedirects(
    documents,
    [
      { from: "/guide", to: "/guide/home/" },
      { from: "/start", to: "/en/guide/home/?tab=install#step" },
    ],
    { locales: ["en"], defaultLocale: "en" },
    ["locale"],
    { editions: "values", omitDefaults: true },
  )
  const targets = new Map(aliases.map(({ from, to }) => [from, to]))
  assert.equal(targets.get("/guide/home/"), "/guide/")
  assert.equal(targets.get("/en/guide/home/"), "/guide/")
  assert.equal(targets.get("/start/"), "/guide/?tab=install#step")
  assert.equal(targets.has("/guide/"), false)
})

test("the redirect page refreshes, links and is not indexed; its target is escaped", () => {
  const html = redirectHtml('/a/?q="x"&y<')
  assert.match(html, /<meta name="robots" content="noindex">/)
  assert.match(html, /<link rel="canonical" href="\/a\/\?q=&quot;x&quot;&amp;y&lt;">/)
  assert.match(
    html,
    /<meta http-equiv="refresh" content="0; url=\/a\/\?q=&quot;x&quot;&amp;y&lt;">/,
  )
  assert.doesNotMatch(html, /"x"/)
})

test("removed routes are old pages and redirects that the next build serves as neither", () => {
  const before = {
    documents: [{ route: "/a/" }, { route: "/b/" }, { route: "/c/" }],
    redirects: [{ from: "/old/", to: "/a/" }],
  } as Pick<Manifest, "documents" | "redirects">
  assert.deepEqual(
    removedRoutes(before, {
      routes: ["/a/", "/c/new/"],
      redirects: [{ from: "/c/", to: "/c/new/" }],
    }),
    ["/b/", "/old/"],
  )
  assert.deepEqual(
    removedRoutes(before, {
      routes: ["/a/", "/b/", "/c/"],
      redirects: [{ from: "/old/", to: "/a/" }],
    }),
    [],
  )
})

const page = (route: string, markdown: string) =>
  compileMarkdown(markdown, `content${route}page.md`, "body", 1, (_source, url) =>
    url === "sibling.md" ? "/guide/sibling/" : url,
  )

test("compiled Markdown records site-absolute links and images with lines, after relative links resolve", () => {
  const compiled = page(
    "/guide/a/",
    "See [b](/guide/b/#x) and [s](sibling.md).\n\n![logo](/assets/logo.png)\n\n[ext](https://example.com) [rel](#top)",
  )
  assert.deepEqual(compiled.links, [
    { url: "/guide/b/#x", line: 1 },
    { url: "/guide/sibling/", line: 1 },
    { url: "/assets/logo.png", line: 3, image: true },
    { url: "#top", line: 5 },
  ])
  assert.equal(compileMarkdown("No links.", "x.md").links, undefined)
})

test("broken links are page paths, Markdown or build files the site does not publish; host files are not checked", () => {
  const doc = (route: string, links: { url: string; line?: number }[]) =>
    ({
      key: route,
      route,
      title: route,
      identity: { scope: "s", id: route, dimensions: {} },
      mode: "markdown",
      provenance: [],
      omitted: [],
      sections: [
        {
          id: "body",
          artifacts: [
            { markdown: "", html: "", links, provenance: [{ source: `content${route}page.md` }] },
          ],
        },
      ],
    }) as unknown as Document
  const documents = [
    doc("/a/", [
      { url: "/b/", line: 1 },
      { url: "/b", line: 2 },
      { url: "/old/#x", line: 3 },
      { url: "/gone/", line: 4 },
      { url: "/content/a/index.md" },
      { url: "/content/a/sections/body.md" },
      { url: "/content/a/sections/nope.md", line: 7 },
      { url: "/llms.txt" },
      { url: "/missing.json", line: 9 },
      { url: "/assets/logo.png" },
      { url: "/b/page.html" },
    ]),
    doc("/b/", []),
  ]
  assert.deepEqual(
    brokenLinks(documents, [{ from: "/old/", to: "/b/" }]).map((link) => [
      link.url,
      link.reason,
      link.source,
      link.line,
    ]),
    [
      ["/gone/", "page", "content/a/page.md", 4],
      ["/content/a/sections/nope.md", "file", "content/a/page.md", 7],
    ],
    "/missing.json, /assets/logo.png and /b/page.html may be files the host serves",
  )
})

test("the build refuses a site with a broken link, naming the file and line; a redirect for the old URL fixes it", async () => {
  const { checkSite } = await import("../packages/cli/src/web.ts")
  const compiled = page("/guide/a/", "Intro.\n\nRead [the old page](/guide/start/).")
  const documents = [
    {
      key: "a",
      route: "/guide/a/",
      title: "A",
      identity: { scope: "guide", id: "a", dimensions: {} },
      mode: "markdown",
      provenance: [],
      omitted: [],
      sections: [
        {
          id: "body",
          artifacts: [{ ...compiled, provenance: [{ source: "content/guides/a.md" }] }],
        },
      ],
    },
    {
      key: "b",
      route: "/guide/getting-started/",
      title: "B",
      identity: { scope: "guide", id: "getting-started", dimensions: {} },
      mode: "markdown",
      provenance: [],
      omitted: [],
      sections: [],
    },
  ] as unknown as Document[]
  assert.throws(
    () => checkSite(documents),
    (error: unknown) =>
      error instanceof DocsError &&
      error.code === "DOCS_LINK_BROKEN" &&
      error.location.source === "content/guides/a.md" &&
      error.location.line === 3 &&
      /\/guide\/start\//.test(error.message),
  )
  assert.deepEqual(
    checkSite(documents, [{ from: "/guide/start", to: "/guide/getting-started/" }]),
    [
      { from: "/guide/", to: "/guide/a/" },
      { from: "/guide/start/", to: "/guide/getting-started/" },
    ],
  )
})

test("a scope's own URL opens its first page in the default edition, unless a page or redirect owns it", () => {
  const doc = (scope: string, id: string, dimensions: Record<string, string> = {}) => ({
    key: `${scope}/${id}@${JSON.stringify(dimensions)}`,
    route: editionRoute({ scope, id, dimensions }, id),
    title: id,
    identity: { scope, id, dimensions },
  })
  const documents = [
    doc("components", "card", { version: "v1", locale: "fr" }),
    doc("components", "card", { version: "v1", locale: "en" }),
    doc("reference/api", "pets"),
    doc("reference", "overview"),
    doc("reference", "api"),
    doc("guide", "start"),
  ]
  assert.deepEqual(scopeRootRedirects(documents, { defaultLocale: "en" }, ["/guide/"]), [
    { from: "/components/", to: "/components/version/v1/locale/en/card/" },
    { from: "/reference/", to: "/reference/overview/" },
  ])
  assert.deepEqual(
    scopeRootRedirects(documents).find((redirect) => redirect.from === "/components/"),
    { from: "/components/", to: "/components/version/v1/locale/fr/card/" },
    "without a default, the first edition listed",
  )
})

test("headings get GitHub-style anchors that survive sanitizing; repeats are numbered", () => {
  assert.equal(headingSlug("Install the CLI (v2)!"), "install-the-cli-v2")
  assert.equal(headingSlug("Propriétés de `Disclosure`"), "propriétés-de-disclosure")
  const compiled = compileMarkdown("## Usage\n\n### Usage\n\n## <b>!</b>\n\n## Done", "x.md")
  assert.deepEqual(compiled.headings, [
    { id: "usage", text: "Usage", depth: 2 },
    { id: "usage-1", text: "Usage", depth: 3 },
    { id: "done", text: "Done", depth: 2 },
  ])
  assert.match(compiled.html, /<h2 id="usage">Usage<\/h2>/)
  assert.match(compiled.html, /<h3 id="usage-1">Usage<\/h3>/)
  assert.doesNotMatch(compiled.html, /user-content-/)
  assert.equal(compileMarkdown("No headings.", "x.md").headings, undefined)
})

test("fragments must name a section or heading of the target page, including same-page links", () => {
  const doc = (route: string, markdown: string) => {
    const compiled = compileMarkdown(markdown, `content${route}page.md`, "body", 1)
    return {
      key: route,
      route,
      title: route,
      identity: { scope: "s", id: route, dimensions: {} },
      mode: "markdown",
      provenance: [],
      omitted: [],
      sections: [
        {
          id: "body",
          artifacts: [{ ...compiled, provenance: [{ source: `content${route}page.md` }] }],
        },
      ],
    } as unknown as Document
  }
  const documents = [
    doc(
      "/a/",
      "## Install\n\n[ok](/b/#setup) [section](/b/#body) [bad](/b/#missing) [self](#install) [selfbad](#nope) [old](/old/#anything)",
    ),
    doc("/b/", "## Setup"),
  ]
  assert.deepEqual(
    brokenLinks(documents, [{ from: "/old/", to: "https://example.com/" }]).map((link) => [
      link.url,
      link.reason,
      link.line,
    ]),
    [
      ["/b/#missing", "fragment", 3],
      ["#nope", "fragment", 3],
    ],
  )
})

test("an anchor repeated on a page is reported: a heading whose slug is a section ID", () => {
  const compiled = compileMarkdown("### Props", "content/notes/x.md", "body", 2)
  const document = {
    key: "k",
    route: "/c/",
    sections: [
      { id: "props", artifacts: [{ ...compiled, provenance: [{ source: "content/notes/x.md" }] }] },
    ],
  } as unknown as Document
  assert.deepEqual(duplicateAnchors([document]), [
    { document: "k", anchor: "props", source: "content/notes/x.md" },
  ])
})

test("hosts that read _redirects get real 301s for the old URL with and without its slash", () => {
  assert.equal(
    hostRedirects([
      { from: "/a/old/", to: "/a/new/#x" },
      { from: "/b/", to: "https://example.com/b" },
    ]),
    "/a/old/ /a/new/#x 301\n/a/old /a/new/#x 301\n/b/ https://example.com/b 301\n/b https://example.com/b 301\n",
  )
})

test("with the published static files, an image link must name one of them or a built asset", () => {
  const doc = {
    key: "/a/",
    route: "/a/",
    title: "A",
    identity: { scope: "s", id: "a", dimensions: {} },
    mode: "markdown",
    provenance: [],
    omitted: [],
    sections: [
      {
        id: "body",
        artifacts: [
          {
            markdown: "",
            html: "",
            provenance: [{ source: "content/a.md" }],
            links: [
              { url: "/logo.png", image: true, line: 1 },
              { url: "/missing.png", image: true, line: 2 },
              { url: "/assets/docs-x.css", image: true },
              { url: "/download.zip", line: 4 },
            ],
          },
        ],
      },
    ],
  } as unknown as Document
  assert.deepEqual(
    brokenLinks([doc], [], new Set(["/logo.png"])).map((link) => [
      link.url,
      link.reason,
      link.line,
    ]),
    [["/missing.png", "file", 2]],
  )
  assert.deepEqual(brokenLinks([doc]), [], "without the file list, images are the host's")
})

test("a link with malformed percent-escapes is reported, not thrown", () => {
  const doc = {
    key: "/a/",
    route: "/a/",
    title: "A",
    identity: { scope: "s", id: "a", dimensions: {} },
    mode: "markdown",
    provenance: [],
    omitted: [],
    sections: [
      {
        id: "body",
        artifacts: [
          {
            markdown: "",
            html: "",
            provenance: [{ source: "content/a.md" }],
            links: [
              { url: "/b/%zz", line: 1 },
              { url: "/a/#%E0%A4%A", line: 2 },
              { url: "/a/%62ody/", line: 3 },
            ],
          },
        ],
      },
    ],
  } as unknown as Document
  assert.deepEqual(
    brokenLinks([doc]).map((link) => [link.url, link.reason]),
    [
      ["/b/%zz", "page"],
      ["/a/#%E0%A4%A", "fragment"],
      ["/a/%62ody/", "page"],
    ],
  )
})

test("a reusable fragment cache respects the resolver's inputs and recomputes unpinned custom decisions", async () => {
  const { createCompiler } = await import("@docs-sdk-dev/core")
  const cache = new Map()
  const read = async () => ({ text: "[Install](./install.md)", revision: "source" })
  const page = { id: "intro", scope: "guide", title: "Intro", file: "intro.md" }
  let route = "/first/"
  const resolve = () => route
  const rendered = async (linkRevision?: string) =>
    (await createCompiler(read, cache, resolve, { linkRevision }).page(page)).sections[0]!
      .artifacts[0]!.markdown
  assert.match(await rendered("first"), /first/)
  route = "/second/"
  assert.match(await rendered("second"), /second/)
  route = "/dynamic/"
  assert.match(await rendered(), /dynamic/)
  route = "/updated/"
  assert.match(await rendered(), /updated/)
})

test("resolve local image references against their published route, including extensionless and escaped filenames", () => {
  const body = [
    "![Plan](../../media/floor%20plan.svg#room)",
    "![Logo][brand]",
    "![Outdoor](./missing.png?size=2)",
    "![Duplicate][brand]",
    "![CDN](//static.example.org/remote.png)",
    "",
    "[brand]: /media/logo",
    "[unused]: /missing-unused/",
    "",
  ].join("\n")
  const route = "/guide/visitor/"
  const rendered = page(route, body)
  const doc = {
    key: "visitor",
    route,
    sections: [
      { id: "body", artifacts: [{ ...rendered, provenance: [{ source: "visitor.md" }] }] },
    ],
  } as unknown as Document
  const files = new Set(["/media/floor plan.svg", "/media/logo"])
  assert.deepEqual(
    brokenLinks([doc], [], files).map((link) => [link.url, link.reason, link.line, link.section]),
    [["./missing.png?size=2", "file", 3, "body"]],
  )
  files.add("/guide/visitor/missing.png")
  assert.ok(
    brokenLinks([doc], [], files).some((link) => link.url.startsWith("./missing")),
    "the root copy needs the relative image too",
  )
  files.add("/missing.png")
  assert.deepEqual(brokenLinks([doc], [], files), [])
  files.delete("/media/logo")
  assert.deepEqual(
    brokenLinks([doc], [], files)
      .filter((link) => link.url === "/media/logo")
      .map((link) => link.line),
    [2, 4],
  )
})

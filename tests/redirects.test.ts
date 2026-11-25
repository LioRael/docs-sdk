import test from "node:test"
import assert from "node:assert/strict"
import { DocsError, redirectHtml, removedRoutes, resolveRedirects, type Manifest } from "@docs-sdk-dev/core"

const routes = ["/guide/getting-started/", "/components/disclosure/"]
const fails = (redirects: unknown[], pattern: RegExp) => assert.throws(() => resolveRedirects(redirects as never, routes),
  (error: unknown) => error instanceof DocsError && error.code === "DOCS_REDIRECT_INVALID" && pattern.test(error.message))

test("redirects normalize to route form and sort; targets may carry a fragment or leave the site", () => {
  assert.deepEqual(resolveRedirects([
    { from: "/start", to: "/guide/getting-started/#install" },
    { from: "/a/old/", to: "https://example.com/docs" },
  ], routes), [{ from: "/a/old/", to: "https://example.com/docs" }, { from: "/start/", to: "/guide/getting-started/#install" }])
})

test("a redirect may not hide a page, repeat, escape the site or point at a missing route", () => {
  fails([{ from: "/guide/getting-started", to: "/components/disclosure/" }], /would hide the page/)
  fails([{ from: "/x", to: routes[0] }, { from: "/x/", to: routes[1] }], /Two redirects start from \/x\//)
  for (const from of ["x", "/", "/a?b", "/a#b", "/a/../b", "//host/a", "/a b"]) fails([{ from, to: routes[0] }], /must be a site path/)
  fails([{ from: "/old", to: "/guide/missing/" }], /does not publish/)
  fails([{ from: "/old", to: "https://" }], /not a valid URL/)
  fails([{ from: "/old" }], /needs a target/)
})

test("the redirect page refreshes, links and is not indexed; its target is escaped", () => {
  const html = redirectHtml('/a/?q="x"&y<')
  assert.match(html, /<meta name="robots" content="noindex">/)
  assert.match(html, /<link rel="canonical" href="\/a\/\?q=&quot;x&quot;&amp;y&lt;">/)
  assert.match(html, /<meta http-equiv="refresh" content="0; url=\/a\/\?q=&quot;x&quot;&amp;y&lt;">/)
  assert.doesNotMatch(html, /"x"/)
})

test("removed routes are old pages and redirects that the next build serves as neither", () => {
  const before = { documents: [{ route: "/a/" }, { route: "/b/" }, { route: "/c/" }], redirects: [{ from: "/old/", to: "/a/" }] } as
    Pick<Manifest, "documents" | "redirects">
  assert.deepEqual(removedRoutes(before, { routes: ["/a/", "/c/new/"], redirects: [{ from: "/c/", to: "/c/new/" }] }), ["/b/", "/old/"])
  assert.deepEqual(removedRoutes(before, { routes: ["/a/", "/b/", "/c/"], redirects: [{ from: "/old/", to: "/a/" }] }), [])
})

import test from "node:test"
import assert from "node:assert/strict"
import { DocsError, type Document } from "@docs-sdk-dev/core"
import { sitemap } from "../packages/cli/src/web.ts"

const doc = (route: string) => ({ route }) as Document

test("the sitemap lists each route once under the site URL, with no timestamps", () => {
  const xml = sitemap("https://docs.example.com/", [doc("/guide/a/"), doc("/guide/b/"), doc("/guide/a/")])
  assert.equal(xml, [
    '<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    "  <url><loc>https://docs.example.com/guide/a/</loc></url>", "  <url><loc>https://docs.example.com/guide/b/</loc></url>",
    "</urlset>", ""].join("\n"))
  assert.equal(sitemap("https://docs.example.com", [doc("/x/")]), sitemap("https://docs.example.com/", [doc("/x/")]))
})

test("an invalid site URL fails clearly", () => {
  for (const url of ["docs.example.com", "ftp://docs.example.com", "https://docs.example.com/?a=1", "https://docs.example.com/#top"])
    assert.throws(() => sitemap(url, []), (error: unknown) => error instanceof DocsError && error.code === "DOCS_SITE_INVALID", url)
})

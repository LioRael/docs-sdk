/**
 * Site search at scale: builds the per-locale index the site's search box downloads for synthetic pages (a title and
 * a short body each), then times parsing it into a searcher and looking up the last page's unique term, as the Lenso
 * Docs search benchmark does. Sizes are positional: `bun run bench:search 1000 10000`.
 */
import { buildSearchIndex, canonicalJson, createCompiler, searchRecords } from "@docs-sdk-dev/core"
import { splitSearchIndex } from "@docs-sdk-dev/reader/search"
import { searchFields } from "@docs-sdk-dev/web/search-contract"
import { searchFiles } from "@docs-sdk-dev/site/adapter"
import { createStaticSearchClient } from "@zbsearch/static"
import { gzipSync } from "node:zlib"
import { createSearch } from "@docs-sdk-dev/reader/search"
const words = [
  "configure",
  "deploy",
  "cache",
  "router",
  "token",
  "schema",
  "render",
  "stream",
  "plugin",
  "locale",
  "version",
  "theme",
]
const sizes = (process.argv.slice(2).length ? process.argv.slice(2) : ["100", "1000", "10000"]).map(
  Number,
)
if (sizes.some((size) => !Number.isSafeInteger(size) || size < 1 || size > 100000))
  throw new Error("Use page counts from 1 to 100000.")
for (const size of sizes) {
  const text = (index: number) =>
    `Page ${index} explains how to ${words[index % 12]} the ${words[(index * 7) % 12]} for feature${index}. ` +
    `It covers ${words[(index * 3) % 12]} options, ${words[(index * 5) % 12]} defaults and troubleshooting steps for production deployments.\n`
  const compiler = createCompiler(async (path) => ({
    text: text(Number(/\d+/.exec(path)![0])),
    revision: path,
  }))
  const documents = await Promise.all(
    Array.from({ length: size }, (_, index) =>
      compiler.page({
        scope: `area-${index % 20}`,
        id: `page-${index}`,
        title: `Feature ${index} guide`,
        file: `p${index}.md`,
        dimensions: { locale: "en" },
      } as never),
    ),
  )
  let start = performance.now()
  const index = buildSearchIndex(documents)
  const site = splitSearchIndex(index).get("en") ?? index
  const json = canonicalJson(site)
  const buildMs = performance.now() - start
  start = performance.now()
  const search = createSearch(JSON.parse(json))
  const prepareMs = performance.now() - start
  start = performance.now()
  const found = search.query(`feature${size - 1}`, { limit: 5 }).results[0]?.route
  const queryMs = performance.now() - start
  if (!found?.includes(`page-${size - 1}/`))
    throw new Error(`The unique term did not find page-${size - 1}.`)
  // The site's static index: what the search box fetches for its first query (dictionary, manifest and the shards).
  start = performance.now()
  const files = await searchFiles(searchRecords(documents))
  const staticBuildMs = performance.now() - start
  const fetched: string[] = []
  const client = createStaticSearchClient({
    fetchBytes: async (path) => {
      fetched.push(path)
      return files.get(path)!
    },
  })
  await client.preload()
  const hit = (
    await client.search<{ route: string }>({
      term: `feature${size - 1}`,
      properties: [...searchFields],
      limit: 5,
    })
  ).hits[0]?.document.route
  if (!hit?.includes(`page-${size - 1}/`))
    throw new Error(`The static index did not find page-${size - 1}.`)
  const staticKB = Math.round(client.stats().bytesFetched / 1000)
  const staticGzipKB = Math.round(
    fetched.reduce((total, path) => total + gzipSync(files.get(path)!).length, 0) / 1000,
  )
  const staticTotalKB = Math.round(
    [...files.values()].reduce((total, bytes) => total + bytes.length, 0) / 1000,
  )
  console.log(
    JSON.stringify({
      size,
      staticFirstQueryKB: staticKB,
      staticFirstQueryGzipKB: staticGzipKB,
      staticTotalKB,
      staticBuildMs: Math.round(staticBuildMs),
      kB: Math.round(json.length / 1000),
      gzipKB: Math.round(gzipSync(json).length / 1000),
      buildMs: Math.round(buildMs),
      prepareMs: Math.round(prepareMs),
      queryMs: Number(queryMs.toFixed(1)),
      found,
    }),
  )
}

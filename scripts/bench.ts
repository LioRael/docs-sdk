import { inlineSource } from "@docs-sdk-dev/core/sources"
import { performance } from "node:perf_hooks"
import { readdir, readFile, stat } from "node:fs/promises"
import { createHash } from "node:crypto"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import {
  buildSearchIndex,
  buildSemanticIndex,
  canonicalJson,
  createCompiler,
  encodeSemanticShards,
  createManifest,
  documentMarkdown,
  markdown,
} from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { createSearch } from "@docs-sdk-dev/reader/search"
import { analyzeImpact, buildSourceIndex } from "@docs-sdk-dev/core"
import { createReader, createSemanticReader } from "@docs-sdk-dev/reader"
import { capture, loadProject, project } from "../packages/node/src/project.ts"

const count = Number(process.argv[2] ?? 1000)
if (!Number.isSafeInteger(count) || count < 1 || count > 20000)
  throw new Error("Use a page count from 1 to 20000.")
const time =
  <T>(label: string, fn: () => Promise<T>) =>
  async () => {
    const start = performance.now()
    const result = await fn()
    console.log(
      JSON.stringify({
        label,
        ms: Number((performance.now() - start).toFixed(2)),
        rssMiB: Number((process.memoryUsage().rss / 1048576).toFixed(1)),
      }),
    )
    return result
  }
await time("real samples core compile", async () => {
  const root = "apps/playground"
  const snapshot = await capture(root)
  return project(snapshot, await loadProject(root, snapshot)).compile()
})()
const template = defineTemplate<number>({
  id: "bench",
  source: "bench.ts",
  sections: [
    {
      id: "overview",
      title: "Overview",
      build: ({ data }) => markdown(`Component ${data}: configure the control.`),
    },
    {
      id: "props",
      title: "Props",
      build: () => markdown("| Option | Default |\n| --- | --- |\n| open | false |"),
    },
  ],
})
const collection = defineCollection({
  id: "bench",
  scope: "components",
  template,
  from: inlineSource(() =>
    Array.from({ length: count }, (_, index) => ({
      id: `component-${index}`,
      title: `Component ${index}`,
      data: index,
    })),
  ),
})
const { records: entries } = await collection.from.load({
  scope: collection.scope,
  files: [],
  glob: () => [],
  stat: async () => undefined,
  read: async () => {
    throw Error("Unexpected fixture read")
  },
})
const compiler = createCompiler(async () => {
  throw new Error("Unexpected read")
})
const docs = await time(`cold compile: ${count} pages`, () =>
  compiler.collection(collection, entries, { definitionRevision: "bench" }),
)()
await time(`shared reorder with warm fragment cache: ${count} pages`, () =>
  compiler.collection(collection, entries, {
    definitionRevision: "bench",
    config: { order: ["props", "overview"] },
  }),
)()
const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const { index } = await time(`semantic index: ${count} pages`, async () =>
  buildSemanticIndex(docs, { digest }),
)()
const semantic = createSemanticReader(index)
await time("resolve 1000 entities and their contains relations", async () => {
  for (let index = 0; index < 1000; index++) {
    const id = `document:components/component-${index % count}`
    semantic.resolve(id)
    semantic.relations(id, { type: "contains" })
  }
})()
const shards = await time(`encode semantic shards: ${count} pages`, async () =>
  encodeSemanticShards(index, { digest }),
)()
const shardBytes = shards.files.map((file) => Buffer.byteLength(file.text))
console.log(
  JSON.stringify({
    semanticEntities: index.entities.length,
    semanticRelations: index.relations.length,
    expandedIndexBytes: Buffer.byteLength(canonicalJson(index)),
    shardFiles: shards.files.length,
    shardBytesTotal: shardBytes.reduce((total, size) => total + size, 0),
    largestShardBytes: Math.max(...shardBytes),
  }),
)
const sourceIndex = await time(`source index: ${count} pages`, async () =>
  buildSourceIndex(index),
)()
const impactReport = await time(`impact of a shared template change: ${count} pages`, async () =>
  analyzeImpact({
    changes: [{ path: "bench.ts", change: "modified" }],
    sources: sourceIndex,
    semantic,
  }),
)()
console.log(
  JSON.stringify({
    impactDocuments: impactReport.documents.length,
    dependenciesBytes: Buffer.byteLength(JSON.stringify(sourceIndex)),
  }),
)
const searchIndex = await time(`search index: ${count} pages`, async () => buildSearchIndex(docs))()
const searcher = createSearch(searchIndex)
await time("100 search queries", async () => {
  for (let index = 0; index < 100; index++)
    searcher.query(`component ${index} configure props`, { limit: 5 })
})()
console.log(
  JSON.stringify({
    searchEntries: searchIndex.entries.length,
    searchBytes: Buffer.byteLength(canonicalJson(searchIndex)),
  }),
)
const manifest = createManifest(docs, "bench")
const first = docs[0]!
const reader = createReader(
  manifest,
  async () => "## Props\n\n| Option | Default |\n| --- | --- |\n| open | false |\n",
)
const section = await time("read 1000 exact sections", async () => {
  for (let index = 0; index < 999; index++) await reader.read(first.identity, "props")
  return reader.read(first.identity, "props")
})()
console.log(
  JSON.stringify({
    fullPageBytes: Buffer.byteLength(documentMarkdown(first)),
    sectionBytes: Buffer.byteLength(section!.markdown),
  }),
)
try {
  const dir = "apps/playground/dist/site/assets"
  const sizes = await Promise.all(
    (await readdir(dir))
      .filter((file) => file.endsWith(".js"))
      .map(async (file) => [file, (await stat(`${dir}/${file}`)).size] as const),
  )
  console.log(
    JSON.stringify({
      javascriptBytes: Object.fromEntries(sizes),
      guideHtmlBytes: (await readFile("apps/playground/dist/site/index.html")).length,
    }),
  )
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
}

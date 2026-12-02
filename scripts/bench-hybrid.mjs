// Run from a built checkout: node scripts/bench-hybrid.mjs 30
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile, appendFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { gzipSync } from "node:zlib"

const size = Number(process.argv[2] ?? 30)
if (!Number.isSafeInteger(size) || size < 1) throw new Error("Supply a positive page count.")
const cli = resolve("packages/cli/dist/cli.js")
const scratch = resolve(".docs-sdk")
await mkdir(scratch, { recursive: true })
const root = await mkdtemp(join(scratch, "hybrid-bench-"))
const results = []
try {
  for (const mode of ["static", "partial", "full", "island"]) {
    const project = join(root, mode)
    const pages = join(project, "content/pages/guide")
    const site = join(project, "site")
    await mkdir(pages, { recursive: true })
    await mkdir(site)
    await writeFile(join(project, "package.json"), '{"private":true,"type":"module"}')
    const interactive = mode === "island"
    await writeFile(join(project, "docs.config.ts"), 'import {defineConfig} from "@docs-sdk-dev/site/config";export default defineConfig(' +
      (interactive ? '{ components: [{name:"Counter", markdown:()=>"Counter preview",web:"site/counter.tsx"}] }' : '{}') + ')')
    if (interactive) await writeFile(join(site, "counter.tsx"), 'import {createSignal} from "solid-js";export default function Counter(){const [n,set]=createSignal(0);return <button onClick={()=>set(n()+1)}>{n()}</button>}')
    if (mode !== "static") await writeFile(join(site, "theme.tsx"), 'import {defineTheme} from "@docs-sdk-dev/solid/theme";export default defineTheme({renderers:{' +
      (mode === "full" ? 'paragraph:p=>p.renderDefault(),link:p=>p.renderDefault(),strong:p=>p.renderDefault(),codeBlock:p=>p.renderDefault(),' : '') +
      'heading:p=><h2 id={p.node.anchor} data-bench-heading="">{p.children}</h2>}})')
    const ext = interactive ? ".mdx" : ".md"
    function pageText(i) {
      return "# Guide " + i + "\n\n" + Array.from({ length: 10 }, (_, j) =>
        "## Topic " + j + "\n\nRead **the example** at [its anchor](#topic-" + j + ").\n\n```sh\nbun run example\n```\n").join("\n") +
        (interactive ? "\n<Counter />\n" : "")
    }
    for (let i = 0; i < size; i++) await writeFile(join(pages, "page-" + i + ext), pageText(i))
    function build() {
      const start = performance.now()
      execFileSync(process.execPath, [cli, "build", "--root", project], { env: { ...process.env, DOCS_SDK_PROJECTION_CACHE: "on" }, stdio: ["ignore", "pipe", "inherit"] })
      return Math.round(performance.now() - start)
    }
    const coldMs = build(), warmMs = build()
    await appendFile(join(pages, "page-0" + ext), "\nOne edit.\n")
    const editMs = build()
    const output = join(project, "dist/site")
    const html = await readFile(join(output, "guide/page-0/index.html"))
    const entry = html.toString().match(/<script[^>]+data-docs-client[^>]+src="([^"]+)"/)?.[1]
    if (!entry) throw new Error("Missing client entry.")
    const assets = await readdir(join(output, "assets"), { recursive: true })
    let jsGzipBytes = 0
    for (const asset of assets.filter(name => name.endsWith(".js"))) jsGzipBytes += gzipSync(await readFile(join(output, "assets", asset))).byteLength
    results.push({ mode, pages: size, coldMs, warmMs, editMs, sampleHtmlBytes: html.length, entryGzipBytes: gzipSync(await readFile(join(output, entry))).length, jsGzipBytes })
  }
  console.log(JSON.stringify(results, null, 2))
} finally { await rm(root, { recursive: true, force: true }) }

import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { chromium } from "playwright"
import { captureExampleRuntimeEvidence } from "@docs-sdk-dev/cli/example-runtime"
import { servePreview } from "../packages/cli/dist/dev.js"

if (!process.argv[2]) throw Error("Pass the built Example Runtime checkout")
const owner = resolve(process.argv[2])
const fromOwner = createRequire(join(owner, "package.json"))
const { createRuntime, defineExample, restoreExample } = await import(pathToFileURL(fromOwner.resolve("@example-runtime/core")))
const { viteAdapter, previewHeaders } = await import(pathToFileURL(fromOwner.resolve("@example-runtime/browser-vite")))
const { fixtures } = await import(pathToFileURL(join(owner, "examples/fixtures.ts")))
const browserOptions = process.env.EXAMPLE_RUNTIME_BROWSER === "bundled" ? {} : { channel: "chrome" }
const runtime = createRuntime({ adapters: [viteAdapter(browserOptions)] })
await mkdir(".docs-sdk", {recursive:true})
const project = await mkdtemp(resolve(".docs-sdk/live-runtime-"))
async function put(path, bytes) {
  const dest = join(project, path)
  await mkdir(dirname(dest), {recursive:true})
  await writeFile(dest, bytes)
}
const previews = new Map()
const remote = Bun.serve({hostname:"127.0.0.1", port:0, fetch(request) {
  const path = new URL(request.url).pathname
  const bytes = previews.get(path)
  return bytes ? new Response(bytes, {headers:previewHeaders(remote.url.origin, path)}) : new Response(null, {status:404})
}})
const results = []
const docs = (...args) => JSON.parse(execFileSync("node", [resolve("packages/cli/dist/cli.js"), ...args, "--root", project], {encoding:"utf8"}))
try {
  for (const fixture of fixtures) {
    const example = defineExample(fixture)
    const session = runtime.run(example, {trust:"trusted-client"})
    try {
      const {manifestDigest, files} = await captureExampleRuntimeEvidence(session)
      const snapshot = await session.snapshot()
      assert.equal(restoreExample(snapshot).revision, example.revision)
      const report = JSON.parse(files.get("evidence/report.json"))
      assert.equal(report.status, "passed", JSON.stringify(report))
      assert.deepEqual(report.checks.map(check => [check.kind, check.status]), fixture.verification.map(check => [check.kind, "passed"]))
      const framework = example.target.framework
      const folder = `content/snapshots/${framework}`
      for (const [path, text] of files) await put(`${folder}/${path}`, text)
      for (const file of snapshot.files.filter(file => file.path.startsWith("preview/"))) previews.set(`/${framework}/${file.path}`, file.content)
      results.push({framework, id:example.id, revision:example.revision, manifestDigest, manifestPath:`${folder}/manifest.json`,
        src:new URL(`/${framework}/${snapshot.manifest.preview.entry}`, remote.url).href, checks:report.checks.map(check => check.kind)})
    } finally { await session.stop() }
  }
  await put("docs.config.ts", `import {defineConfig} from '@docs-sdk-dev/site/config'
    import {defineComponent, source} from '@docs-sdk-dev/core'
    import {exampleRuntimeProvider} from '@docs-sdk-dev/cli/example-runtime'
    export default defineConfig({ providers: ${JSON.stringify(results.map(({manifestPath,manifestDigest}) => [manifestPath,manifestDigest]))}.map(([path, pin]) => exampleRuntimeProvider(path,pin)),
      components: [defineComponent({name:'RuntimePreview', web:source.module('site/preview.tsx',{export:'RuntimePreview'}),
        props:{framework:{type:'string',required:true}}, markdown: ({props}) => 'Verified '+props.framework+' counter.'})] })`)
  await put("site/preview.tsx", `const urls = ${JSON.stringify(Object.fromEntries(results.map(item => [item.framework,item.src])))}
    export function RuntimePreview(props) {return <iframe title={props.framework} src={urls[props.framework]} sandbox="allow-scripts" referrerpolicy="no-referrer" />}`)
  await put("content/pages/guide/counters.mdx", "# Live counters\n\n"+results.map(({framework}) => `<RuntimePreview framework="${framework}" />`).join("\n\n"))
  assert.equal(docs("build").documents, 1)
  const site = await servePreview(project, {port:0})
  try {
    const browser = await chromium.launch(browserOptions)
    try {
      const page = await browser.newPage()
      await page.goto(new URL("guide/counters/", site.url).href)
      for (const row of results) {
        const fact = docs("entity", `example:${row.id}`)
        assert.equal(fact.id, `example:${row.id}`)
        assert.equal(fact.status, "found")
        const {data, provenance} = fact.resolution.value
        assert.equal(data.revision, row.revision)
        assert.equal(data.status, "passed")
        assert.deepEqual(data.checks, row.checks.map(kind => ({kind, status:"passed"})))
        assert.equal(provenance.find(item => item.source === row.manifestPath)?.revision, row.manifestDigest)
        const frame = page.frameLocator(`iframe[title="${row.framework}"]`)
        await frame.getByRole("button", {name:"Count: 0"}).click()
        await frame.getByRole("button", {name:"Count: 1"}).waitFor()
        row.browser = "Count: 0 -> Count: 1"
      }
      const markdown = await readFile(join(project, "dist/site/content/guide/counters/index.md"), "utf8")
      for (const row of results) assert.ok(markdown.includes(`Verified ${row.framework} counter.`))
      console.log(JSON.stringify(results.map(({src, ...row}) => row), null, 2))
    } finally { await browser.close() }
  } finally { await site.close() }
} finally { remote.stop(true); await rm(project, {recursive:true, force:true}) }

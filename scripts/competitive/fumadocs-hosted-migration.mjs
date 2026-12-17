// Run after the broad migration; the new directory remains a buildable Docs SDK project.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { cp, mkdir, readFile, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"

const [checkout, trial, destination, cacheDirectory] = process.argv.slice(2)
if (!destination)
  throw Error(
    "Supply the pinned Fumadocs checkout, broad migration trial, and a new output directory. Optional fourth argument: verified capture cache.",
  )
const revision = "794a87cef5cef0c130a207d64fcd0c79a1fd5516"
const host = "https://fumadocs-3wpi97e9n-fumadocs.vercel.app"
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex")
/**
 * @typedef {{ oldUrl: string, route: string, source: string, locale: string, status: string }} CoverageRoute
 * @typedef {{
 *   original: string, originalSha: string, projection: string, captureSha: string,
 *   scope: string, id: string | undefined
 * }} HostedReceipt
 */
const pins = /** @type {{ files: Record<string, string> }} */ (
  JSON.parse(await readFile(new URL("./fumadocs-hosted-captures.json", import.meta.url), "utf8"))
)
const coverage = /** @type {{ revision: string, routes: CoverageRoute[] }} */ (
  JSON.parse(await readFile(join(trial, "coverage.json"), "utf8"))
)
assert.equal(coverage.revision, revision)
/** @type {Map<string, { title: string, source: string, body: string }>} */
const captures = new Map()
for (const [path, sha] of Object.entries(pins.files)) {
  let bytes
  if (cacheDirectory)
    bytes = await readFile(join(cacheDirectory, path.slice(1).replaceAll("/", "_")))
  else {
    const response = await fetch(host + path, {
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    })
    if (!response.ok) throw Error(path + ": " + response.status)
    bytes = Buffer.from(await response.arrayBuffer())
  }
  assert.equal(digest(bytes), sha, path)
  const text = bytes.toString("utf8")
  const headers = [
    ...text.matchAll(
      /^# ([^\n]+)\nURL: (\S+)\nSource: https:\/\/raw\.githubusercontent\.com\/fuma-nama\/fumadocs\/refs\/heads\/main\/apps\/docs\/(\S+)\n/gm,
    ),
  ]
  for (const [index, header] of headers.entries()) {
    const [, title, url, source] = header
    const body = text
      .slice(header.index + header[0].length, headers[index + 1]?.index ?? text.length)
      .trim()
    assert.ok(body, url)
    const captured = { title, source, body }
    if (captures.has(url)) assert.deepEqual(captures.get(url), captured, url)
    captures.set(url, captured)
  }
}

const root = resolve(destination)
await mkdir(root) // Never overwrite a previous trial.
for (const item of ["content", "public", "package.json", "docs.inputs.json"])
  await cp(join(trial, "host", item), join(root, item), { recursive: true })
await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
/** @type {Map<string, unknown[]>} */
const groups = new Map()
/** @type {Map<string, string>} */
const sources = new Map()
/** @type {Map<string, HostedReceipt>} */
const receipts = new Map()
const native = new Set()
for (const route of coverage.routes) {
  const captured = captures.get(route.oldUrl)
  assert.equal(captured?.source, route.source, route.oldUrl)
  if (route.status === "built") {
    native.add(route.route)
    continue
  }
  const original = "content/upstream/" + route.source
  let originalSha = sources.get(original)
  if (!originalSha) {
    const bytes = execFileSync("git", [
      "-C",
      checkout,
      "show",
      revision + ":apps/docs/" + route.source,
    ])
    await mkdir(dirname(join(root, original)), { recursive: true })
    await writeFile(join(root, original), bytes)
    sources.set(original, (originalSha = digest(bytes)))
  }
  const path = route.route
    .replace(/^\/(ja|zh-TW)\//, "/")
    .split("/")
    .filter(Boolean)
  const id = path.pop(),
    scope = path.join("/")
  const projection = "content/upstream-projections" + route.route + "publication.md"
  await mkdir(dirname(join(root, projection)), { recursive: true })
  await writeFile(join(root, projection), captured.body)
  const page = {
    id,
    dimensions: { locale: route.locale },
    title: captured.title,
    source: original,
    url: host + route.oldUrl,
    projection,
    projectionFormat: "document",
  }
  if (!groups.has(scope)) groups.set(scope, [])
  groups.get(scope).push(page)
  receipts.set(route.route, {
    original,
    originalSha,
    projection,
    captureSha: digest(captured.body),
    scope,
    id,
  })
}
await writeFile(join(root, "content/hosted-pages.json"), JSON.stringify(Object.fromEntries(groups)))
const oldRoutes = coverage.routes
  .filter((r) => r.oldUrl + "/" !== r.route)
  .map((r) => ({ from: r.oldUrl + "/", to: r.route }))
await writeFile(join(root, "content/original-redirects.json"), JSON.stringify(oldRoutes))
const originalConfig = await readFile(join(trial, "host/docs.config.ts"), "utf8")
await writeFile(join(root, "native.config.ts"), originalConfig)
const selection = /** @type {{ include: string[] }} */ (
  JSON.parse(await readFile(join(root, "docs.inputs.json"), "utf8"))
)
selection.include.push("native.config.ts")
await writeFile(join(root, "docs.inputs.json"), JSON.stringify(selection))
await writeFile(
  join(root, "docs.config.ts"),
  `import native from "./native.config.ts"
import { hostedPages } from "@docs-sdk-dev/core/sources"
import groups from "./content/hosted-pages.json" with { type: "json" }
import originalRedirects from "./content/original-redirects.json" with { type: "json" }
const redirects = [...new Map([...(native.redirects ?? []), ...originalRedirects].map(r => [r.from, r])).values()]
const collections = Object.entries(groups).map(([scope, pages], index) => ({ id:"upstream-" + index, scope, from:hostedPages({id:"upstream-" + index,pages}) }))
export default {...native, redirects, collections: [...(native.collections ?? []), ...collections]}
`,
)
const cli = resolve("packages/cli/dist/cli.js")
const build = /** @type {{ directory: string, inventoryRevision: string }} */ (
  JSON.parse(
    execFileSync(process.execPath, [cli, "build", "--root", root], {
      encoding: "utf8",
      maxBuffer: 16 * 1024 * 1024,
    }),
  )
)
const output = join(root, build.directory)
const publication = await openPinnedReader(build.inventoryRevision, {
  readBytes: (file) => readFile(join(output, file)),
  sha256: digest,
})
const facts = createSemanticLoader(publication.manifest.semantic, publication.readText)
const docs = new Map(publication.manifest.documents.map((page) => [page.route, page]))
assert.equal(docs.size, coverage.routes.length)
let redirects = 0
for (const route of coverage.routes) {
  const page = docs.get(route.route)
  assert.ok(page, route.route)
  const artifact = await publication.reader.read(page.identity)
  assert.ok(artifact?.markdown.trim(), route.route)
  const html = await publication.readText(route.route.slice(1) + "index.html")
  const original = route.oldUrl + "/"
  if (original !== route.route) {
    const redirect = await publication.readText(original.slice(1) + "index.html")
    assert.ok(redirect.includes(route.route), original)
    redirects++
  }
  const receipt = receipts.get(route.route)
  if (receipt) {
    assert.ok(
      html.includes("data-docs-widget") && artifact.markdown.includes(host + route.oldUrl),
      route.route,
    )
    const body = await publication.readText(page.sections[0].markdown)
    assert.ok(body.split("[Open the legacy page]")[0].trim().length > 0, route.route)
    const resolved = await facts.resolve(
      "legacy:" + receipt.scope + "/" + receipt.id,
      page.identity.dimensions,
    )
    assert.equal(resolved.status, "exact", route.route)
    const provenance = resolved.value.provenance
    assert.ok(
      provenance.some((p) => p.source === receipt.original && p.revision === receipt.originalSha),
      receipt.original,
    )
    assert.ok(
      provenance.some((p) => p.source === receipt.projection && p.revision === receipt.captureSha),
      receipt.projection,
    )
  }
}
const routes = coverage.routes.map((r) => {
  const warnings = (docs.get(r.route).losses ?? []).filter((loss) => loss.severity === "warning")
  return {
    source: r.source,
    original: r.oldUrl,
    route: r.route,
    locale: r.locale,
    mode: native.has(r.route) ? "native" : "hosted-projection",
    projectionWarnings: warnings.length,
    ...(warnings.length
      ? { affectedTargets: [...new Set(warnings.map((loss) => loss.target))] }
      : {}),
  }
})
await writeFile(join(root, "migration-routes.json"), JSON.stringify(routes, null, 2) + "\n")
const record = {
  sourceRevision: revision,
  deployment: host,
  inventoryRevision: build.inventoryRevision,
  sourceLocales: new Set(coverage.routes.map((r) => r.source)).size,
  applicableRoutes: docs.size,
  nativeRoutes: native.size,
  upstreamProjectionRoutes: receipts.size,
  verifiedOriginalRedirects: redirects,
  routesWithProjectionWarnings: routes.filter((r) => r.projectionWarnings).length,
}
await writeFile(join(root, "migration-receipt.json"), JSON.stringify(record, null, 2) + "\n")
console.log(JSON.stringify(record, null, 2))

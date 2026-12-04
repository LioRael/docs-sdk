import { readFile } from "node:fs/promises"
import { resolve, sep } from "node:path"
import { parseArgs } from "node:util"
import { gzipSync } from "node:zlib"
import { parse } from "parse5"

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    baseline: { type: "string" },
    "max-growth": { type: "string", default: "0.05" },
    "byte-margin": { type: "string", default: "256" },
  },
})
const maxGrowth = Number(values["max-growth"])
const byteMargin = Number(values["byte-margin"])
if (
  positionals.length > 1 ||
  !Number.isFinite(maxGrowth) ||
  maxGrowth < 0 ||
  !Number.isSafeInteger(byteMargin) ||
  byteMargin < 0
) {
  throw new Error(
    "Pass [site-directory] and optionally --baseline PATH --max-growth FRACTION --byte-margin BYTES.",
  )
}

const root = resolve(positionals[0] ?? "apps/web/dist/site")
const baseline = values.baseline && resolve(values.baseline)
const origin = "https://site.invalid"
const routes = ["/get-started/introduction/", "/zh-CN/get-started/introduction/"]
const budgets = { html: 8 * 1024, blockingCss: 24 * 1024, headModules: 16 * 1024 }
const twoslashRoute = "/site/appearance/"
const twoslashSelector = "[data-docs-twoslash]"

function filePath(root, pathname) {
  const file = resolve(root, "." + decodeURIComponent(pathname))
  if (!file.startsWith(root + sep)) throw new Error(`Path outside Site output: ${pathname}`)
  return file
}

function inspectHead(html) {
  const document = parse(html)
  const head = document.childNodes
    .find((node) => node.tagName === "html")
    ?.childNodes.find((node) => node.tagName === "head")
  if (!head) throw new Error("The document has no head")
  return head.childNodes.map(({ tagName, attrs }) => ({
    tagName,
    attributes: Object.fromEntries((attrs ?? []).map(({ name, value }) => [name, value])),
  }))
}

async function inventory(root, paths, page, inspectCss = false) {
  const urls = [...new Set(paths.map((path) => new URL(path, page).href))]
  return Promise.all(
    urls.map(async (href) => {
      const url = new URL(href)
      if (url.origin !== origin) throw new Error(`Undeclared host for startup resource: ${href}`)
      const bytes = await readFile(filePath(root, url.pathname))
      return {
        path: url.pathname,
        raw: bytes.length,
        gzip: gzipSync(bytes).length,
        ...(inspectCss && { twoslash: bytes.includes(twoslashSelector) }),
      }
    }),
  )
}

async function measure(root, route) {
  const page = new URL(route, origin)
  const html = await readFile(filePath(root, route + "index.html"))
  const head = inspectHead(html.toString())
  const cssPaths = []
  const modulePaths = []
  let islandResources = false
  for (const { tagName, attributes } of head) {
    if ("data-docs-island-hint" in attributes || "data-docs-island-resources" in attributes)
      islandResources = true
    if (tagName === "link" && attributes.rel === "stylesheet") cssPaths.push(attributes.href)
    if (tagName === "link" && attributes.rel === "modulepreload") modulePaths.push(attributes.href)
    if (tagName === "script" && attributes.src && attributes.type !== "application/json")
      modulePaths.push(attributes.src)
  }
  const [stylesheets, modules] = await Promise.all([
    inventory(root, cssPaths, page, true),
    inventory(root, modulePaths, page),
  ])
  const size = {
    html: gzipSync(html).length,
    blockingCss: stylesheets.reduce((total, asset) => total + asset.gzip, 0),
    headModules: modules.reduce((total, asset) => total + asset.gzip, 0),
  }
  return {
    route,
    size,
    stylesheets,
    modules,
    islandResources,
    twoslashMarkup: html.includes(" data-docs-twoslash"),
  }
}

const violations = []
const results = []
for (const route of routes) {
  const [result, previous] = await Promise.all([
    measure(root, route),
    baseline && measure(baseline, route),
  ])
  const { islandResources, stylesheets, modules, size } = result
  if (islandResources)
    violations.push(`${route} declares preload resources for a page without islands.`)
  if (stylesheets.some((asset) => asset.twoslash))
    violations.push(`${route} loads the Twoslash stylesheet on a page without Twoslash.`)
  if (!stylesheets.length || !modules.length)
    violations.push(`${route} lost its startup stylesheet or script.`)
  for (const [metric, limit] of Object.entries(budgets)) {
    if (size[metric] > limit)
      violations.push(`${route} ${metric} uses ${size[metric]} gzip bytes, limit ${limit}.`)
    if (!previous) continue
    const before = previous.size[metric]
    const allowance = Math.max(byteMargin, Math.ceil(before * maxGrowth))
    if (size[metric] > before + allowance)
      violations.push(
        `${route} ${metric} grew from ${before} to ${size[metric]} gzip bytes, allowance ${allowance}.`,
      )
  }
  results.push({ ...result, ...(previous && { baseline: previous.size }) })
}

const twoslash = await measure(root, twoslashRoute)
if (!twoslash.twoslashMarkup || !twoslash.stylesheets.some((asset) => asset.twoslash))
  violations.push(`${twoslashRoute} needs the Twoslash markup and its initial stylesheet.`)

console.log(
  JSON.stringify(
    {
      budgets,
      ...(baseline && { paired: { baseline, maxGrowth, byteMargin } }),
      results,
      twoslashStyles: twoslash.stylesheets,
      violations,
    },
    null,
    2,
  ),
)
if (violations.length) process.exitCode = 1

import { readFile } from "node:fs/promises"
import { resolve, sep } from "node:path"
import { parseArgs } from "node:util"
import { gzipSync } from "node:zlib"
import { parse } from "parse5"

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    baseline: { type: "string" },
    playground: { type: "string" },
    "baseline-playground": { type: "string" },
    reference: { type: "string" },
    "emit-reference": { type: "boolean", default: false },
    "max-growth": { type: "string", default: "0.05" },
    "byte-margin": { type: "string", default: "256" },
  },
})
const maxGrowth = Number(values["max-growth"])
const byteMargin = Number(values["byte-margin"])
if (
  positionals.length > 1 ||
  (values["baseline-playground"] && !values.playground) ||
  (values["emit-reference"] && !values.playground) ||
  (values["emit-reference"] &&
    (values.reference || values.baseline || values["baseline-playground"])) ||
  !Number.isFinite(maxGrowth) ||
  maxGrowth < 0 ||
  !Number.isSafeInteger(byteMargin) ||
  byteMargin < 0
) {
  throw new Error(
    "Pass [site-directory] and optionally --baseline PATH --playground PATH " +
      "--baseline-playground PATH --reference FILE --max-growth FRACTION --byte-margin BYTES. " +
      "Use --emit-reference with the candidate official and Playground outputs to review reference values.",
  )
}

const origin = "https://site.invalid"
const twoslashSelector = "[data-docs-twoslash]"
const startupLimits = {
  html: 8 * 1024,
  blockingCss: 25 * 1024,
  headModules: 16 * 1024,
  headSpeculation: 0,
  headFonts: 0,
  islandAssets: 0,
}
/**
 * @typedef {{
 *   searchLocale?: string,
 *   islands?: boolean,
 *   twoslash?: boolean | "runtime",
 *   diagrams?: boolean,
 *   budgets?: Record<string, number>,
 * }} FixtureOptions
 * @typedef {{ tagName?: string, attrs?: { name: string, value: string }[], childNodes?: ParsedNode[], value?: string }} ParsedNode
 * @typedef {{ href: string, bytes?: number, kind: string }} PlannedFile
 * @typedef {{ version: number, fixtures?: Record<string, Record<string, Record<string, number>>> }} Reference
 */

/**
 * @param {string} route
 * @param {FixtureOptions} [options]
 */
const fixture = (route, { budgets, ...options } = {}) => ({
  route,
  islands: false,
  twoslash: false,
  diagrams: false,
  ...options,
  budgets: { ...startupLimits, ...budgets },
})
const official = {
  name: "official",
  root: resolve(positionals[0] ?? "apps/web/dist/site"),
  baseline: values.baseline && resolve(values.baseline),
  fixtures: [
    fixture("/get-started/introduction/", {
      searchLocale: "en",
      budgets: { searchMetadata: 48 * 1024 },
    }),
    fixture("/zh-CN/get-started/introduction/", {
      searchLocale: "zh-CN",
      budgets: { html: 9 * 1024, searchMetadata: 72 * 1024 },
    }),
    fixture("/site/appearance/", {
      twoslash: true,
      budgets: { html: 24 * 1024 },
    }),
    fixture("/reference/syntax/", {
      budgets: { html: 16 * 1024 },
    }),
    fixture("/framework/rendering/", {
      islands: true,
      twoslash: "runtime",
      budgets: {
        html: 16 * 1024,
        blockingCss: 30 * 1024,
        headSpeculation: 64 * 1024,
        islandAssets: 80 * 1024,
      },
    }),
  ],
}
const playground = {
  name: "playground",
  root: values.playground && resolve(values.playground),
  baseline: values["baseline-playground"] && resolve(values["baseline-playground"]),
  fixtures: [
    fixture("/guide/getting-started/", {
      searchLocale: "en",
      budgets: { searchMetadata: 12 * 1024 },
    }),
    fixture("/guide/authoring/", { diagrams: true }),
    fixture("/guide/deploy/"),
    fixture("/components/version/v1/locale/en/disclosure/", {
      islands: true,
      twoslash: "runtime",
      budgets: {
        blockingCss: 30 * 1024,
        headSpeculation: 96 * 1024,
        islandAssets: 112 * 1024,
      },
    }),
  ],
}

function filePath(root, pathname) {
  const file = resolve(root, "." + decodeURIComponent(pathname))
  if (!file.startsWith(root + sep)) throw new Error(`Path outside Site output: ${pathname}`)
  return file
}

/** @param {ParsedNode} document */
function inspectNodes(document) {
  /** @type {{ node: ParsedNode, head: boolean, attributes: Record<string, string> }[]} */
  const nodes = []
  /** @param {ParsedNode} node */
  function visit(node, inHead = false) {
    const head = inHead || node.tagName === "head"
    const attributes = Object.fromEntries(
      (node.attrs ?? []).map(({ name, value }) => /** @type {const} */ ([name, value])),
    )
    if (node.tagName) nodes.push({ node, head, attributes })
    for (const child of node.childNodes ?? []) visit(child, head)
  }
  visit(document)
  return nodes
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

/**
 * @param {{ raw: number, gzip: number }[]} assets
 * @param {"raw" | "gzip"} key
 */
const sum = (assets, key) => assets.reduce((total, asset) => total + asset[key], 0)

/**
 * @param {string} root
 * @param {{ route: string, searchLocale?: string }} spec
 */
async function measure(root, { route, searchLocale }) {
  const page = new URL(route, origin)
  const html = await readFile(filePath(root, route + "index.html"))
  const cssPaths = []
  const modulePaths = []
  const speculationPaths = []
  const fontPreloads = []
  /** @type {{ files?: PlannedFile[] } | null | undefined} */
  let islandResources
  let islandPlanDeclared = false
  let twoslashMarkup = false
  let diagramSource = false
  let diagramMeta
  let eagerDiagram = false
  let searchIndex
  for (const { node, head, attributes } of inspectNodes(parse(html.toString()))) {
    if ("data-docs-twoslash" in attributes) twoslashMarkup = true
    if (node.tagName === "code" && attributes.class?.split(/\s+/).includes("language-mermaid"))
      diagramSource = true
    if ("data-docs-search-index" in attributes) searchIndex = attributes["data-docs-search-index"]
    if (!head) continue
    if (node.tagName === "meta" && "data-docs-mermaid" in attributes)
      diagramMeta = attributes.content
    if (
      node.tagName === "script" &&
      ("data-docs-mermaid" in attributes || /\/mermaid-/.test(attributes.src ?? ""))
    )
      eagerDiagram = true
    if ("data-docs-island-resources" in attributes) {
      islandPlanDeclared = true
      islandResources = /** @type {{ files?: PlannedFile[] } | null} */ (
        JSON.parse(node.childNodes?.[0]?.value ?? "null")
      )
    }
    if (node.tagName === "link" && attributes.rel === "stylesheet") cssPaths.push(attributes.href)
    if (node.tagName === "link" && attributes.rel === "preload" && attributes.as === "font")
      fontPreloads.push(attributes.href)
    if (node.tagName === "link" && "data-docs-island-hint" in attributes)
      speculationPaths.push(attributes.href)
    else if (node.tagName === "link" && attributes.rel === "modulepreload")
      modulePaths.push(attributes.href)
    if (node.tagName === "script" && attributes.src && attributes.type !== "application/json")
      modulePaths.push(attributes.src)
  }

  const planned = islandResources?.files ?? []
  const searchAssets =
    searchLocale && searchIndex
      ? [searchIndex + "manifest.json", searchIndex + "dictionary.json"]
      : []
  const [stylesheets, modules, speculation, fonts, islandAssets, searchMetadata] =
    await Promise.all([
      inventory(root, cssPaths, page, true),
      inventory(root, modulePaths, page),
      inventory(root, speculationPaths, page),
      inventory(root, fontPreloads, page),
      inventory(
        root,
        planned.map(({ href }) => href),
        origin,
      ),
      inventory(root, searchAssets, page),
    ])
  if (diagramMeta) await inventory(root, [diagramMeta], page)
  const planSizes = new Map(islandAssets.map(({ path, raw }) => [path, raw]))
  const invalidPlan = planned.find(
    ({ href, bytes, kind }) =>
      !["module", "style"].includes(kind) ||
      (bytes !== undefined && planSizes.get(new URL(href, origin).pathname) !== bytes),
  )
  /** @type {Record<string, number>} */
  const size = {
    html: gzipSync(html).length,
    blockingCss: sum(stylesheets, "gzip"),
    headModules: sum(modules, "gzip"),
    headSpeculation: sum(speculation, "raw"),
    headFonts: sum(fonts, "raw"),
    islandAssets: sum(islandAssets, "raw"),
    searchMetadata: sum(searchMetadata, "gzip"),
  }
  return {
    route,
    size,
    stylesheets,
    modules,
    speculation,
    fonts,
    islandAssets,
    searchMetadata,
    searchIndex,
    islandResources: islandPlanDeclared,
    invalidPlan,
    twoslashMarkup,
    diagramSource,
    diagramMeta,
    eagerDiagram,
  }
}

const selected = [official, playground].filter(({ root }) => root)
const referenceVersion = 1
const referencePath = values.reference && resolve(values.reference)
const reference =
  referencePath && /** @type {Reference} */ (JSON.parse(await readFile(referencePath, "utf8")))
if (reference && reference.version !== referenceVersion)
  throw new Error(`Unsupported resource budget reference version in ${referencePath}.`)

/**
 * @param {string} name
 * @param {{ route: string, budgets: Record<string, number> }} spec
 */
function referenceMetrics(name, spec) {
  if (!reference) return
  const record = reference.fixtures?.[name]?.[spec.route]
  const keys = Object.keys(spec.budgets)
  if (
    !record ||
    Object.keys(record).length !== keys.length ||
    keys.some((key) => !Number.isSafeInteger(record[key]) || record[key] < 0)
  )
    throw new Error(
      `Invalid resource budget reference for ${name} ${spec.route} in ${referencePath}.`,
    )
  return record
}

const violations = []
const results = []
for (const { name, root, baseline, fixtures } of selected) {
  if (reference && Object.keys(reference.fixtures?.[name] ?? {}).length !== fixtures.length)
    throw new Error(`Unexpected routes in the ${name} reference in ${referencePath}.`)
  for (const spec of fixtures) {
    const [result, previous] = await Promise.all([
      measure(root, spec),
      baseline && measure(baseline, spec),
    ])
    const { route } = result
    const recorded = referenceMetrics(name, spec)
    const fail = (message) => violations.push(`${name} ${route} ${message}`)
    if (!result.stylesheets.length || !result.modules.length)
      fail("lost its startup stylesheet or script.")
    if (result.islandResources !== spec.islands || (spec.islands && !result.islandAssets.length))
      fail(
        spec.islands
          ? "needs a declared island plan with emitted files."
          : "declares preload resources for a page without islands.",
      )
    if (result.invalidPlan) fail(`has an inconsistent island plan for ${result.invalidPlan.href}.`)
    const hasTwoslash = result.stylesheets.some((asset) => asset.twoslash)
    if (spec.twoslash === true && (!hasTwoslash || !result.twoslashMarkup))
      fail("needs the Twoslash markup and its initial stylesheet.")
    if (spec.twoslash === false && hasTwoslash) fail("loads Twoslash styles without using them.")
    if (spec.diagrams && (!result.diagramSource || !result.diagramMeta || result.eagerDiagram))
      fail("requires readable diagram source and a deferred runtime URL.")
    if (!spec.diagrams && (result.diagramMeta || result.eagerDiagram))
      fail("references a diagram runtime without using it.")
    if (spec.searchLocale && result.searchIndex !== `/search/${spec.searchLocale}/`)
      fail("does not point to its own locale's search index.")
    for (const [metric, limit] of Object.entries(spec.budgets)) {
      const amount = result.size[metric]
      const unit = ["headSpeculation", "headFonts", "islandAssets"].includes(metric)
        ? "raw bytes"
        : "gzip bytes"
      if (amount > limit) fail(`${metric} uses ${amount} ${unit}, limit ${limit}.`)
      function compare(before, source) {
        if (before === undefined) return
        const allowance = Math.max(byteMargin, Math.ceil(before * maxGrowth))
        if (amount > before + allowance)
          fail(
            `${metric} grew from ${before} to ${amount} ${unit} against ${source}, allowance ${allowance}.`,
          )
      }
      compare(recorded?.[metric], "the CI reference")
      compare(previous?.size[metric], "the historical artifact")
    }
    results.push({
      fixture: name,
      ...result,
      budgets: spec.budgets,
      ...(previous && { baseline: previous.size }),
      ...(recorded && { reference: recorded }),
    })
  }
}

if (values["emit-reference"]) {
  if (violations.length) console.error(violations.join("\n"))
  else {
    const fixtures = Object.fromEntries(
      selected.map(({ name }) => [
        name,
        Object.fromEntries(
          results
            .filter(({ fixture }) => fixture === name)
            .map(({ route, size, budgets }) => [
              route,
              Object.fromEntries(Object.keys(budgets).map((metric) => [metric, size[metric]])),
            ]),
        ),
      ]),
    )
    console.log(JSON.stringify({ version: referenceVersion, fixtures }, null, 2))
  }
} else {
  console.log(
    JSON.stringify(
      {
        ...(referencePath && { reference: { path: referencePath, maxGrowth, byteMargin } }),
        ...(official.baseline || playground.baseline
          ? {
              paired: {
                baseline: official.baseline,
                baselinePlayground: playground.baseline,
                maxGrowth,
                byteMargin,
              },
            }
          : {}),
        results,
        violations,
      },
      null,
      2,
    ),
  )
}
if (violations.length) {
  console.error(violations.join("\n"))
  process.exitCode = 1
}

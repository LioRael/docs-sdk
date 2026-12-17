/** Pin the same upstream tree and source-locale denominator as the original Experience trial. */
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, posix, resolve } from "node:path"
import { hostedLinkResolver, retainHostedLinks } from "./fumadocs-hosted-links.mjs"
import { prepareFumadocsArticle } from "./fumadocs-broad-adapter.mjs"
import { markdownLinks, parsePageFrontmatter } from "@docs-sdk-dev/core"
import { migrateFumadocs, applyFumadocs } from "../../packages/cli/dist/migrate.js"
import { buildSite } from "../../packages/cli/dist/operations.js"

/** @typedef {import("@docs-sdk-dev/reader").Manifest} Manifest */

const clone = resolve(process.argv[2])
const revision = "794a87cef5cef0c130a207d64fcd0c79a1fd5516"
const trial = await mkdtemp(join(tmpdir(), "fumadocs-broad-"))
const original = join(trial, "original"),
  host = join(trial, "host")
const archive = join(trial, "inputs.tar")
const prefix = "content/docs/"
const frameworkFolder = prefix + "(framework)/[framework]/"
const options = {
  i18n: { languages: ["en", "zh-TW", "ja"], defaultLanguage: "en", hideLocale: "default-locale" },
}
/**
 * @param {string} root
 * @param {string} file
 * @param {string | Buffer} text
 */
async function put(root, file, text) {
  await mkdir(dirname(join(root, file)), { recursive: true })
  await writeFile(join(root, file), text)
}
try {
  await mkdir(original)
  await mkdir(host)
  execFileSync(
    "git",
    [
      "archive",
      "-o",
      archive,
      revision + ":apps/docs",
      "content/docs",
      "public",
      "lib/framework.ts",
    ],
    { cwd: clone },
  )
  execFileSync("tar", ["-xf", archive, "-C", original])
  const config = await readFile(join(original, "lib/framework.ts"), "utf8")
  const names = new Map(
    [...config.matchAll(/\{ value: '([^']+)', name: '([^']+)' \}/g)].map((match) => [
      match[1],
      match[2],
    ]),
  )
  const frameworks = [...names.keys()]
  assert.deepEqual(frameworks, ["next", "react-router", "tanstack-start", "waku", "astro"])
  const baseline = await migrateFumadocs(original, options)
  assert.equal(baseline.summary.pages, 465)
  const topLevel = new Set(
    baseline.pages
      .filter((page) => page.file.startsWith(frameworkFolder))
      .map((page) => {
        const first = page.file.slice(frameworkFolder.length).split("/")[0]
        return first.replace(/(?:\.(?:ja|zh-TW))?\.mdx?$/, "")
      })
      .filter((name) => name !== "index"),
  )
  const tree = execFileSync("git", ["ls-tree", "-rz", revision], {
    cwd: clone,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  })
  const tracked = new Set(
    tree
      .split("\0")
      .filter((entry) => /^100(?:644|755) blob /.test(entry))
      .map((entry) => entry.slice(entry.indexOf("\t") + 1)),
  )
  /** @type {Map<string, string>} */
  const snippets = new Map()
  /** @param {string} path */
  function read(path) {
    if (!tracked.has(path)) return undefined
    if (!snippets.has(path))
      snippets.set(
        path,
        execFileSync("git", ["show", revision + ":" + path], { cwd: clone, encoding: "utf8" }),
      )
    return snippets.get(path)
  }
  const iconTar = join(trial, "lucide-static.tgz")
  const iconPackage = process.env.FUMADOCS_LUCIDE_TARBALL
    ? await readFile(process.env.FUMADOCS_LUCIDE_TARBALL)
    : Buffer.from(
        await (
          await fetch("https://registry.npmjs.org/lucide-static/-/lucide-static-1.71.0.tgz")
        ).arrayBuffer(),
      )
  const iconIntegrity = "sha512-" + createHash("sha512").update(iconPackage).digest("base64")
  assert.ok(
    read("pnpm-lock.yaml").includes(
      "lucide-static@1.71.0:\n    resolution: {integrity: " + iconIntegrity + "}",
    ),
  )
  await writeFile(iconTar, iconPackage)
  execFileSync("tar", ["-xf", iconTar, "-C", trial, "package/icons", "package/LICENSE"])
  const iconDir = join(trial, "package/icons")
  const iconAssets = new Set(
    (await readdir(iconDir))
      .filter((file) => file.endsWith(".svg"))
      .map((file) => file.slice(0, -4)),
  )
  /** @type {Set<string>} */
  const usedIcons = new Set()
  /** @type {Map<string, { path: string, bytes: Buffer }>} */
  const sourceAssets = new Map()
  /** @type {Map<string, string>} */
  const sources = new Map()
  for (const page of baseline.pages) {
    const template = page.file.startsWith(frameworkFolder)
    const source = await readFile(join(original, page.file), "utf8")
    const lines = source.split("\n"),
      header = lines.slice(0, page.bodyLine - 1)
    const body = lines.slice(page.bodyLine - 1).join("\n")
    const { staticParams } = /** @type {{ staticParams?: Record<string, string>[] }} */ (
      parsePageFrontmatter(lines, page.file).values
    )
    const allowed =
      staticParams === undefined
        ? frameworks
        : staticParams.map((params) => {
            assert.deepEqual(Object.keys(params), ["framework"], page.file)
            assert.ok(names.has(params.framework), page.file)
            return params.framework
          })
    for (const framework of template ? allowed : ["next"]) {
      const destination = page.file
        .split("/")
        .filter((part) => !/^\(.*\)$/.test(part))
        .map((part) => (part === "[framework]" ? framework : part))
        .join("/")
      assert.ok(!sources.has(destination), "Conflicting upstream route: " + destination)
      sources.set(destination, page.file)
      let materialized = prepareFumadocsArticle({
        file: "apps/docs/" + page.file,
        body,
        framework: template ? framework : undefined,
        frameworkName: names.get(framework),
        read,
        iconAssets,
      })
      const links = markdownLinks(materialized, {
        mdx: destination.endsWith(".mdx"),
        sourceRanges: true,
      })
      /** @type {Map<number, { end: number, text: string }>} */
      const edits = new Map()
      for (const { url, range, image, media } of links) {
        if (image && url.startsWith("/fumadocs-icons/")) usedIcons.add(posix.basename(url))
        if (image && range && /^\.{1,2}\//.test(url) && !/[?#]/.test(url)) {
          const input = posix.join("apps/docs", posix.dirname(page.file), url)
          if (tracked.has(input) && /\.(png|jpg|jpeg|gif|webp|svg)$/i.test(input)) {
            if (!sourceAssets.has(input)) {
              const bytes = execFileSync("git", ["show", revision + ":" + input], {
                cwd: clone,
                maxBuffer: 32 * 1024 * 1024,
              })
              const digest = createHash("sha256").update(bytes).digest("hex")
              sourceAssets.set(input, {
                path: "/fumadocs-assets/" + digest + posix.extname(input),
                bytes,
              })
            }
            edits.set(range.start, { end: range.end, text: sourceAssets.get(input).path })
          }
        }
        if (image || media) continue
        const first = /^\/docs\/([^/#?]+)/.exec(url)?.[1]
        if (range && first && topLevel.has(first))
          edits.set(range.start, { end: range.end, text: "/docs/" + framework + url.slice(5) })
      }
      for (const [start, edit] of [...edits].sort(([a], [b]) => b - a))
        materialized = materialized.slice(0, start) + edit.text + materialized.slice(edit.end)
      await put(host, destination, [...header, materialized].join("\n"))
    }
  }
  await cp(join(original, "public"), join(host, "public"), { recursive: true })
  for (const { path, bytes } of sourceAssets.values()) await put(host, "public" + path, bytes)
  for (const icon of usedIcons)
    await put(host, "public/fumadocs-icons/" + icon, await readFile(join(iconDir, icon)))
  await put(host, "public/fumadocs-icons/LICENSE", await readFile(join(trial, "package/LICENSE")))
  await symlink(resolve("node_modules"), join(host, "node_modules"), "dir")
  await put(
    host,
    "package.json",
    JSON.stringify({ name: "upstream-migration-trial", type: "module" }),
  )
  await put(host, "docs.inputs.json", JSON.stringify({ schemaVersion: 1, include: [] }))
  let plan = await migrateFumadocs(host, options)
  const resolveLink = hostedLinkResolver()
  /** @type {Awaited<ReturnType<typeof retainHostedLinks>>} */
  const receipts = []
  for (const phase of ["unknown", "dependency", "transitive"]) {
    receipts.push(...(await retainHostedLinks(host, plan, resolveLink, phase)))
    plan = await migrateFumadocs(host, options)
  }
  await writeFile(join(trial, "hosted-links.json"), JSON.stringify(receipts, null, 2))
  const skipped = new Map(plan.skipped.map((item) => [item.file, item.reason]))
  assert.equal(plan.summary.pages, sources.size)
  assert.equal(sources.size, 1152, "All published source-locale and framework combinations")
  /** @type {Map<string, { built: number, expected: number }>} */
  const coverage = new Map()
  for (const [file, source] of sources) {
    const item = coverage.get(source) ?? { built: 0, expected: 0 }
    item.expected++
    if (!skipped.has(file)) item.built++
    coverage.set(source, item)
  }
  assert.equal(coverage.size, baseline.summary.pages)
  const entries = [...coverage.values()]
  const summary = {
    revision,
    baseline: baseline.summary,
    staged: plan.summary,
    completeSourceLocales: entries.filter((item) => item.built === item.expected).length,
    partialSourceLocales: entries.filter((item) => item.built > 0 && item.built < item.expected)
      .length,
  }
  console.error(JSON.stringify(summary))
  await writeFile(join(trial, "plan.json"), JSON.stringify(plan))
  await applyFumadocs(host, { ...options, expectedPlan: plan.planRevision })
  await put(
    host,
    "docs.config.ts",
    `import {migratedDimensions, migratedEditions, migratedUrls, migratedRedirects} from "./content/pages/docs/redirects.ts"
export default {dimensions:migratedDimensions, editions:migratedEditions, urls:migratedUrls, redirects:migratedRedirects}`,
  )
  const result = await buildSite(host)
  assert.equal(result.documents, plan.summary.ready)
  const site = join(host, "dist/site")
  const manifest = /** @type {Manifest} */ (
    JSON.parse(await readFile(join(site, "manifest.json"), "utf8"))
  )
  const documents = new Map(manifest.documents.map((page) => [page.route, page]))
  // The root lib targets ES2023, which does not yet declare Map.groupBy.
  const hostedByFile = /** @type {Map<string, typeof receipts>} */ (
    Map.groupBy(receipts, (/** @type {(typeof receipts)[number]} */ receipt) => receipt.file)
  )
  for (const expected of plan.pages.filter((page) => !skipped.has(page.file))) {
    const doc = documents.get(expected.route)
    assert.equal(doc?.title, expected.title)
    const html = await readFile(join(site, doc.route, "index.html"), "utf8")
    assert.ok(html.includes("<h1"), doc.route)
    const markdown = await readFile(join(site, doc.markdown), "utf8")
    assert.ok(markdown.length, doc.route)
    const hosted = hostedByFile.get(expected.file)
    if (hosted) {
      const destinations = new Set(markdownLinks(markdown).map((link) => link.url))
      for (const { target } of hosted)
        assert.ok(destinations.has(target), doc.route + " → " + target)
    }
  }
  for (const framework of ["next", "astro"]) {
    const route = "/docs/" + framework + "/integrations/feedback/"
    const page = documents.get(route)
    const markdown = await readFile(join(site, page.markdown), "utf8")
    assert.ok(
      markdown.includes(read("apps/docs/lib/github.ts").trimEnd()),
      "Complete pinned include on " + route,
    )
    assert.equal(
      markdown.includes("Handle the feedback in a server action."),
      framework === "next",
      route,
    )
    assert.equal(markdown.includes("The endpoint renders on request"), framework === "astro", route)
  }
  const routes = plan.pages.map((page) => {
    const source = sources.get(page.file)
    const reason = skipped.get(page.file)
    return {
      source,
      locale: page.locale,
      framework: source.startsWith(frameworkFolder)
        ? page.file.slice(prefix.length).split("/")[0]
        : null,
      file: page.file,
      oldUrl: page.oldUrl,
      route: page.route,
      status: reason ? "skipped" : "built",
      reason,
      diagnostics: plan.diagnostics.filter(
        (diagnostic) => diagnostic.source === page.file && diagnostic.severity === "error",
      ),
    }
  })
  await writeFile(join(trial, "coverage.json"), JSON.stringify({ revision, routes }, null, 2))
  const directFailures = [...skipped.values()].filter((reason) => reason === "has errors").length
  console.log(
    JSON.stringify(
      {
        ...summary,
        directFailures,
        blockedByLinks: skipped.size - directFailures,
        verifiedDocuments: result.documents,
        inventoryRevision: result.inventoryRevision,
      },
      null,
      2,
    ),
  )
} finally {
  if (process.env.DOCS_KEEP_MIGRATION === "1") console.error(trial)
  else await rm(trial, { recursive: true, force: true })
}

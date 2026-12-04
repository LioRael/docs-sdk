import { createHash } from "node:crypto"
import { lstat, readFile, readdir, realpath } from "node:fs/promises"
import { resolve, relative, isAbsolute, posix } from "node:path"
import {
  canonicalJson,
  DocsError,
  editionRoute,
  inspectMdx,
  markdownLinks,
  parsePageFrontmatter,
  readPage,
} from "@docs-sdk-dev/core"
import type { MigratedPage, MigrationDiagnostic } from "./migrate.js"
import { reviewLensoConfig } from "./lenso-config-migration.js"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
interface LegacyPage {
  source: string
  route: string
  id: string
  scope: string[]
  title: string
  dimensions?: Record<string, string>
  headings?: { id: string; depth: number; text: string }[]
}
const localPath = (path: string) =>
  !isAbsolute(path) && path.split("/").every((p) => p !== ".." && p !== "" && p !== ".")

/** Produce a separate SDK project so the legacy configuration and authoring tree remain usable. */
export async function prepareLensoMigration(
  root: string,
  options: {
    source?: string
    scope?: string
    target?: string
    expectedPlan?: string
    sourceBasePath?: string
    i18n?: unknown
  },
) {
  const source = options.source ?? ".",
    target = options.target ?? "migrated-lenso"
  if (
    (source !== "." && !localPath(source)) ||
    !/^[a-z0-9]+(?:[-.][a-z0-9]+)*$/.test(target) ||
    (options.scope &&
      !options.scope
        .split("/")
        .every((segment) => /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(segment))) ||
    options.i18n
  )
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Use a local Lenso checkout, a new top-level destination and an optional existing scope.",
    )
  if (options.sourceBasePath && !/^https?:\/\/[^/?#@\\]+\/?$/.test(options.sourceBasePath))
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "A partial Lenso migration may specify its original HTTP(S) site origin with --source-base.",
    )
  const base = await realpath(root),
    directory = await realpath(resolve(base, source))
  if (relative(base, directory).split("/")[0] === ".." || isAbsolute(relative(base, directory)))
    throw new DocsError("DOCS_OPERATION_INPUT", "The Lenso checkout must be inside the project.")
  const inputs = new Map<string, string>(),
    outputs = new Map<string, string>()
  const diagnostics: MigrationDiagnostic[] = [],
    skipped: { file: string; reason: string }[] = [],
    pages: MigratedPage[] = []
  const sourceName = (file: string) => posix.join(source, file)
  async function read(file: string, optional = false) {
    const path = resolve(directory, file)
    const resolved = await realpath(path).catch((error: NodeJS.ErrnoException) => {
      if (optional && error.code === "ENOENT") return undefined
      throw error
    })
    if (!resolved) return undefined
    if (resolved !== path || !(await lstat(path)).isFile())
      throw new DocsError("DOCS_OPERATION_INPUT", "Expected a regular local file.", {
        source: sourceName(file),
      })
    const text = await readFile(path, "utf8")
    inputs.set(file, digest(text))
    return text
  }
  const configFile = sourceName("docs.config.ts"),
    config = reviewLensoConfig((await read("docs.config.ts"))!, configFile, diagnostics)
  const inventory = await read("dist/_docs/manifest.json", true)
  const manifest: { pages: LegacyPage[] } | undefined =
    (inventory && JSON.parse(inventory)) || undefined
  const oldByFile = new Map(manifest?.pages.map((p) => [p.source, p])),
    oldRoutes = new Set(manifest?.pages.map((p) => p.route))
  const documents = new Map<string, { row: MigratedPage; text: string; old?: LegacyPage }>()
  const review = (file: string, line: number, message: string) => {
    diagnostics.push({
      source: sourceName(file),
      line,
      code: "MIGRATE_LENSO_PAGE",
      severity: "error",
      message,
    })
    if (!skipped.some((s) => s.file === sourceName(file)))
      skipped.push({ file: sourceName(file), reason: message })
  }
  async function walk(dir: string) {
    if ((await realpath(resolve(directory, dir))) !== resolve(directory, dir))
      throw new DocsError("DOCS_OPERATION_INPUT", "Cannot migrate a linked source directory.", {
        source: sourceName(dir),
      })
    for (const entry of (await readdir(resolve(directory, dir), { withFileTypes: true })).sort(
      (a, b) => a.name.localeCompare(b.name),
    )) {
      const file = posix.join(dir, entry.name),
        path = file.slice(5)
      if (entry.isSymbolicLink()) {
        review(file, 1, "Review the linked source separately.")
        continue
      }
      if (entry.isDirectory()) {
        await walk(file)
        continue
      }
      if (entry.name === "_meta.json") {
        outputs.set("content/pages/" + path, (await read(file))!)
        continue
      }
      if (!/\.mdx?$/.test(path)) {
        review(file, 1, "Move this asset or auxiliary file to an explicit SDK source.")
        continue
      }
      const text = (await read(file))!,
        old = oldByFile.get(path)
      try {
        if (manifest && !old)
          throw Error(
            "This source is absent from the old publication. Review its visibility before including it.",
          )
        const header = parsePageFrontmatter(text.split("\n"), sourceName(file))
        for (const name of ["draft", "private", "hidden", "unlisted"])
          if (header.values[name] === true) {
            review(
              file,
              header.line(name) ?? 1,
              "Review the legacy " + name + " visibility before publishing this page.",
            )
            continue
          }
        if (skipped.some((s) => s.file === sourceName(file))) continue
        if (header.values.scope !== undefined)
          throw Error("Move the legacy frontmatter scope into the matching directory.")
        const page = readPage(path, text, sourceName(file))
        const route = editionRoute(
          { scope: page.scope, id: page.id, dimensions: page.dimensions ?? {} },
          page.slug ?? page.id,
          config.dimensions,
        )
        if (old && old.route !== route)
          throw Error(
            "The legacy route " +
              old.route +
              " differs from " +
              route +
              ". Configure an explicit placement.",
          )
        if (
          old &&
          (old.id !== page.id ||
            old.scope.join("/") !== page.scope ||
            old.title !== page.title ||
            canonicalJson(old.dimensions ?? {}) !== canonicalJson(page.dimensions ?? {}))
        )
          throw Error(
            "The source identity, dimensions or title differs from the old manifest. Review the original metadata.",
          )
        const constructs = path.endsWith(".mdx") ? inspectMdx(page.text) : []
        const unsupported = constructs.find((c) => !c.supported)
        if (unsupported) {
          review(
            file,
            unsupported.line ?? 1,
            "Port the upstream MDX behavior for " + unsupported.name + ".",
          )
          continue
        }
        const row = {
          scope: page.scope,
          id: page.id,
          title: page.title,
          file: sourceName(file),
          bodyLine: header.end + 1,
          oldUrl: old?.route ?? route,
          route,
          group: page.scope,
          constructs,
          ...(page.dimensions?.locale && { locale: page.dimensions.locale }),
        }
        pages.push(row)
        documents.set(path, { row, text, old })
      } catch (error) {
        review(
          file,
          error instanceof DocsError ? (error.location.line ?? 1) : 1,
          (error as Error).message,
        )
      }
    }
  }
  const subtree = options.scope ? "docs/" + options.scope : "docs"
  const hasPages = await lstat(resolve(directory, subtree)).then(
    () => true,
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return false
      throw error
    },
  )
  if (hasPages) await walk(subtree)
  if (!manifest && documents.size)
    diagnostics.push({
      source: sourceName("docs"),
      line: 1,
      severity: "warning",
      code: "MIGRATE_LENSO_INVENTORY",
      message:
        "Provide dist/_docs/manifest.json to verify the old published URLs and heading fragments.",
    })
  const migratedRoutes = new Set([...documents.values()].map((d) => d.row.route))
  const collections = config.collections.filter(
    (c) => !options.scope || c.scope === options.scope || c.scope.startsWith(options.scope + "/"),
  )
  const rendered: string[] = []
  for (const c of collections) {
    if (
      manifest &&
      c.entries.some(
        (e) =>
          !oldRoutes.has(
            editionRoute(
              { scope: c.scope, id: e.id, dimensions: e.dimensions ?? {} },
              e.slug ?? e.id,
              config.dimensions,
            ),
          ),
      )
    ) {
      review(
        "docs.config.ts",
        1,
        "Review collection " + c.id + " because its entries differ from the old publication.",
      )
      continue
    }
    const expression =
      c.literal !== undefined
        ? JSON.stringify(c.literal)
        : "data" + c.field!.map((k) => "[" + JSON.stringify(k) + "]").join("")
    const type =
      c.field?.reduceRight(
        (shape, key) => "{ " + JSON.stringify(key) + ": " + shape + " }",
        "string",
      ) ?? "unknown"
    rendered.push(
      [
        "  defineCollection({",
        "    id: " + JSON.stringify(c.id) + ",",
        "    scope: " + JSON.stringify(c.scope) + ",",
        '    source: "docs.config.ts",',
        "    from: inlineSource(" +
          JSON.stringify(c.entries, null, 2).replaceAll("\n", "\n    ") +
          "),",
        "    template: defineTemplate<" + type + ">({",
        "      id: " + JSON.stringify(c.id) + ",",
        '      source: "docs.config.ts",',
        '      sections: [{ id: "body", build: ({ data }) => markdown(' + expression + ") }],",
        "    }),",
        "  })",
      ].join("\n"),
    )
    for (const e of c.entries) {
      const route = editionRoute(
        { scope: c.scope, id: e.id, dimensions: e.dimensions ?? {} },
        e.slug ?? e.id,
        config.dimensions,
      )
      if (migratedRoutes.has(route))
        throw new DocsError("DOCS_MIGRATION_CONFLICT", "Two Lenso sources claim " + route, {
          source: configFile,
        })
      migratedRoutes.add(route)
      pages.push({
        scope: c.scope,
        id: e.id,
        title: e.title,
        file: configFile,
        bodyLine: 1,
        oldUrl: route,
        route,
        group: c.scope,
        constructs: [],
      })
    }
  }
  for (const [path, doc] of documents) {
    let text = doc.text
    const body = text
      .split("\n")
      .slice(doc.row.bodyLine - 1)
      .join("\n")
    const offset = text.length - body.length
    for (const link of markdownLinks(body, {
      mdx: path.endsWith(".mdx"),
      sourceRanges: true,
      lineOffset: doc.row.bodyLine - 1,
    }).reverse()) {
      const href = link.url.split(/[?#]/)[0]!
      if (!href || /^(?:[a-z]+:|\/\/)/i.test(href)) continue
      const dest = posix.normalize(posix.join(posix.dirname(path), href))
      const route = href.startsWith("/")
        ? href
        : (documents.get(dest)?.row.route ?? oldByFile.get(dest)?.route)
      if (!route || !link.pathRange) {
        review("docs/" + path, link.line ?? 1, "Review unresolved local destination " + href + ".")
        continue
      }
      let to = route
      if (!migratedRoutes.has(route)) {
        if (!options.sourceBasePath || !oldRoutes.has(route)) {
          review(
            "docs/" + path,
            link.line ?? 1,
            "Migrate " + route + " or supply --source-base for its existing published route.",
          )
          continue
        }
        to = options.sourceBasePath.replace(/\/$/, "") + route
      }
      text =
        text.slice(0, offset + link.pathRange.start) + to + text.slice(offset + link.pathRange.end)
    }
    if (doc.old?.headings?.length) {
      const expected = doc.old.headings
      let index = 0,
        fence = ""
      const lines = text.split("\n")
      for (let i = doc.row.bodyLine - 1; i < lines.length; i++) {
        const line = lines[i]!,
          marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
        if (marker) {
          if (!fence) fence = marker
          else if (marker[0] === fence[0] && marker.length >= fence.length) fence = ""
          continue
        }
        if (fence) continue
        const heading = /^(#{2,6})\s+(.+)$/.exec(line)
        if (!heading) continue
        const h = expected[index++]
        if (
          !h ||
          h.depth !== heading[1]!.length ||
          h.text !== heading[2] ||
          !/^[\p{L}\p{N}_-]+$/u.test(h.id)
        ) {
          review(
            "docs/" + path,
            i + 1,
            "Review this legacy heading and its published fragment identifier.",
          )
          break
        }
        lines[i] += " [#" + h.id + "]"
      }
      if (index !== expected.length)
        review(
          "docs/" + path,
          1,
          "Review the published heading inventory before converting the page.",
        )
      text = lines.join("\n")
    }
    if (!skipped.some((s) => s.file === doc.row.file)) outputs.set("content/pages/" + path, text)
  }
  // A page rejected late (for example, a mismatched published anchor) cannot be a local link destination.
  let removed: boolean
  do {
    removed = false
    const deferred = new Set(
      [...documents]
        .filter(([path]) => !outputs.has("content/pages/" + path))
        .map(([, doc]) => doc.row.route),
    )
    for (const [path, doc] of documents) {
      const file = "content/pages/" + path,
        current = outputs.get(file)
      if (current === undefined) continue
      let text = current
      for (const link of markdownLinks(current, {
        mdx: path.endsWith(".mdx"),
        sourceRanges: true,
      }).reverse()) {
        const route = link.url.split(/[?#]/)[0]!
        if (!deferred.has(route) || !link.pathRange) continue
        if (!options.sourceBasePath || !oldRoutes.has(route)) {
          review(
            "docs/" + path,
            link.line ?? 1,
            "Port the linked page " + route + " before migrating " + doc.row.route + ".",
          )
          outputs.delete(file)
          removed = true
          break
        }
        const origin = options.sourceBasePath.replace(/\/$/, "")
        text = text.slice(0, link.pathRange.start) + origin + route + text.slice(link.pathRange.end)
      }
      if (outputs.has(file)) outputs.set(file, text)
    }
  } while (removed)
  // Include each published legacy route absent from the converted authoring tree in the review.
  // Generated plugin rows can share a source string across editions, so use their published route as the review key.
  const knownRoutes = new Set(pages.map((p) => p.oldUrl))
  for (const old of manifest?.pages ?? []) {
    const scope = old.scope.join("/")
    if (
      knownRoutes.has(old.route) ||
      (options.scope && scope !== options.scope && !scope.startsWith(options.scope + "/"))
    )
      continue
    const sourceFile =
      old.source.startsWith("plugin:") || old.source.startsWith("collection:")
        ? "dist/_docs/manifest.json#" + old.route
        : "docs/" + old.source
    pages.push({
      scope: scope || "(root)",
      id: old.id,
      title: old.title,
      file: sourceName(sourceFile),
      bodyLine: 1,
      oldUrl: old.route,
      route: old.route,
      group: scope,
      constructs: [],
    })
    if (!skipped.some((s) => s.file === sourceName(sourceFile)))
      review(
        sourceFile,
        1,
        "Port " +
          old.source +
          " through an explicit Source or Template and verify " +
          old.route +
          ".",
      )
  }
  const outConfig = [
    'import { defineConfig } from "@docs-sdk-dev/node/config"',
    ...(rendered.length
      ? [
          'import { defineCollection, defineTemplate, markdown } from "@docs-sdk-dev/core/authoring"\nimport { inlineSource } from "@docs-sdk-dev/core/sources"',
        ]
      : []),
    "",
    "export default defineConfig({",
    "  site: { title: " + JSON.stringify(config.title) + " },",
    "  dimensions: " + JSON.stringify(config.dimensions) + ",",
    ...(rendered.length ? ["  collections: [", rendered.join(",\n"), "  ],"] : []),
    "})",
    "",
  ].join("\n")
  outputs.set("docs.config.ts", outConfig)
  const files = [...outputs].map(([path, text]) => ({
    path,
    bytes: Buffer.byteLength(text),
    sha256: digest(text),
  }))
  const planRevision = digest(
    canonicalJson({
      target,
      inputs: [...inputs],
      files,
      diagnostics,
      sourceBasePath: options.sourceBasePath ?? null,
    }),
  )
  if (options.expectedPlan && options.expectedPlan !== planRevision)
    throw new DocsError("DOCS_PLAN_STALE", "The reviewed Lenso inputs or converted output changed.")
  const redirects: { from: string; to: string }[] = []
  const extras: { config?: never; sourceBasePath?: string } = options.sourceBasePath
    ? { sourceBasePath: options.sourceBasePath }
    : {}
  const plan = {
    ...extras,
    from: "lenso" as const,
    source,
    pages,
    diagnostics,
    redirects,
    summary: {
      pages: pages.length,
      ready: pages.filter((p) => !skipped.some((s) => s.file === p.file)).length,
      needsWork: skipped.length,
      errors: diagnostics.filter((d) => d.severity === "error").length,
      warnings: diagnostics.filter((d) => d.severity === "warning").length,
    },
  }
  return {
    plan,
    outputs,
    files,
    result: {
      target,
      planRevision,
      written: files.map((f) => posix.join(target, f.path)),
      skipped,
      redirects,
      next:
        "Review every diagnostic and compare the old publication. Run docs check and docs build in " +
        target +
        " with your installed Docs SDK.",
    },
  }
}

import { lstat, mkdir, mkdtemp, readdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises"
import { dirname, isAbsolute, posix, relative, resolve } from "node:path"
import { DocsError, inspectMdx, markdownLinks, semanticComponents, type MdxConstruct } from "@docs-sdk-dev/core"

export interface MigrationDiagnostic {
  code: string
  severity: "error" | "warning" | "info"
  source: string
  line?: number
  message: string
  /** A mechanical fix the apply step makes: replace a link target on this line. */
  fix?: { line: number; from: string; to: string }
}
export interface MigratedPage {
  scope: string
  id: string
  title: string
  description?: string
  file: string
  /** Line where the content starts after frontmatter; the Docs SDK page should read from here. */
  bodyLine: number
  oldUrl: string
  route: string
  group: string
  constructs: MdxConstruct[]
}

const identifier = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^[-.]+|[-.]+$/g, "") || "page"

/**
 * Read only plain `key: value` frontmatter, with optional quotes. Anything else (lists, nesting, multi-line values)
 * is reported and dropped rather than guessed, since parsing YAML properly needs a parser this host does not ship.
 */
function frontmatter(text: string, source: string, diagnostics: MigrationDiagnostic[]) {
  const lines = text.split("\n")
  if (lines[0]?.trim() !== "---") return { fields: {} as Record<string, string>, bodyLine: 1 }
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---")
  if (end === -1) {
    diagnostics.push({ code: "MIGRATE_FRONTMATTER", severity: "error", source, line: 1, message: "Frontmatter is not closed with ---." })
    return { fields: {}, bodyLine: 1 }
  }
  const fields: Record<string, string> = {}
  for (let index = 1; index < end; index++) {
    const line = lines[index]!
    if (!line.trim() || line.trim().startsWith("#")) continue
    const match = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line)
    const value = match?.[2]?.trim() ?? ""
    if (!match || !value || /^[[{|>&*!]/.test(value) || /^\s/.test(line)) {
      diagnostics.push({ code: "MIGRATE_FRONTMATTER", severity: "warning", source, line: index + 1,
        message: `Frontmatter line ${JSON.stringify(line.trim())} is not a plain key: value and was not carried over.` })
      continue
    }
    fields[match[1]!] = /^(["']).*\1$/.test(value) ? value.slice(1, -1) : value
  }
  return { fields, bodyLine: end + 2 }
}

type Meta = { title?: string; pages?: string[] }

/**
 * Compile a Fumadocs content folder into a Docs SDK migration plan: pages with stable IDs and routes in Fumadocs
 * navigation order, a redirect for every URL that changes, and a located diagnostic for everything that does not
 * carry over as-is. It writes nothing.
 */
export async function migrateFumadocs(root: string, options: { source?: string; scope?: string } = {}) {
  const source = options.source ?? "content/docs"
  const base = options.scope ?? "docs"
  const directory = resolve(root, source)
  const local = relative(await realpath(root), await realpath(directory).catch(() => {
    throw new DocsError("DOCS_SOURCE_MISSING", `No Fumadocs content at ${source}.`, { source })
  }))
  if (!local || local.startsWith("..") || isAbsolute(local)) throw new DocsError("DOCS_OPERATION_INPUT", "The source must be inside the project.", { field: "input.source" })
  if (!base.split("/").every(part => identifier.test(part))) throw new DocsError("DOCS_OPERATION_INPUT", `Invalid scope ${base}.`, { field: "input.scope" })

  const diagnostics: MigrationDiagnostic[] = []
  const pages: MigratedPage[] = []
  const project = (path: string) => posix.join(source, path)

  async function folder(path: string, group: string) {
    const entries = await readdir(resolve(directory, path), { withFileTypes: true })
    const names = new Map<string, "page" | "folder">()
    for (const entry of entries) {
      if (entry.isDirectory()) names.set(entry.name, "folder")
      else if (/\.mdx?$/.test(entry.name)) names.set(entry.name.replace(/\.mdx?$/, ""), "page")
    }
    let meta: Meta = {}
    const metaFile = posix.join(path, "meta.json")
    if (entries.some(entry => entry.name === "meta.json")) {
      try { meta = JSON.parse(await readFile(resolve(directory, metaFile), "utf8")) } catch (error) {
        diagnostics.push({ code: "MIGRATE_META", severity: "error", source: project(metaFile), message: `meta.json is not valid JSON: ${(error as Error).message}` })
      }
    }
    // Fumadocs orders by meta.json `pages`; "...rest" places the unlisted items, alphabetically.
    const order: { name: string; group: string }[] = []
    const listed = new Set<string>()
    let current = meta.title && path ? meta.title : group
    const rest = () => [...names.keys()].filter(name => !listed.has(name)).sort().map(name => ({ name, group: current }))
    for (const item of meta.pages ?? ["...rest"]) {
      const separator = /^---(.*)---$/.exec(item)
      if (separator) { current = separator[1]!.trim() || current; continue }
      if (item === "...rest") { const remaining = rest(); remaining.forEach(entry => listed.add(entry.name)); order.push(...remaining); continue }
      if (item.startsWith("!")) { listed.add(item.slice(1)); continue }
      if (/^\[.*\]\(.*\)$/.test(item)) {
        diagnostics.push({ code: "MIGRATE_META_LINK", severity: "warning", source: project(metaFile),
          message: `Navigation link ${item} has no Docs SDK equivalent yet and was not carried over.` })
        continue
      }
      if (!names.has(item)) {
        diagnostics.push({ code: "MIGRATE_META_UNKNOWN", severity: "warning", source: project(metaFile), message: `meta.json lists ${item}, which does not exist.` })
        continue
      }
      listed.add(item)
      order.push({ name: item, group: current })
    }
    for (const name of names.keys()) if (!listed.has(name)) diagnostics.push({ code: "MIGRATE_UNLISTED", severity: "info",
      source: project(posix.join(path, names.get(name) === "folder" ? name
        : entries.find(entry => entry.isFile() && entry.name.replace(/\.mdx?$/, "") === name)!.name)),
      message: `${name} is not in ${project(metaFile)}, so Fumadocs hides it from navigation; it is not migrated.` })

    for (const { name, group: section } of order) {
      if (names.get(name) === "folder") { await folder(posix.join(path, name), section); continue }
      const file = entries.find(entry => entry.isFile() && entry.name.replace(/\.mdx?$/, "") === name)!.name
      const relativeFile = posix.join(path, file)
      const text = await readFile(resolve(directory, relativeFile), "utf8")
      const sourceFile = project(relativeFile)
      const { fields, bodyLine } = frontmatter(text, sourceFile, diagnostics)
      for (const key of Object.keys(fields)) if (key !== "title" && key !== "description") diagnostics.push({ code: "MIGRATE_FIELD_DROPPED", severity: "info",
        source: sourceFile, message: `Frontmatter ${key} has no Docs SDK page field yet and is not carried over.` })
      const title = fields.title ?? name
      if (!fields.title) diagnostics.push({ code: "MIGRATE_TITLE", severity: "warning", source: sourceFile, line: 1,
        message: `No title in frontmatter; using ${JSON.stringify(name)}.` })
      const scope = [base, ...path.split("/").filter(Boolean).map(slug)].join("/")
      const id = slug(name)
      if (id !== name) diagnostics.push({ code: "MIGRATE_RENAMED", severity: "info", source: sourceFile,
        message: `${name} becomes the ID ${id}, since Docs SDK IDs are lowercase letters, digits, dots and dashes.` })
      const oldUrl = "/" + [base, ...path.split("/").filter(Boolean), ...(name === "index" ? [] : [name])].join("/")
      const body = text.split("\n").slice(bodyLine - 1).join("\n")
      const constructs = file.endsWith(".mdx") ? inspectMdx(body, { lineOffset: bodyLine - 1 }) : []
      const bodyLines = body.split("\n")
      for (const construct of constructs.filter(item => !item.supported && item.kind === "esm" && item.line)) {
        // Imports of Fumadocs UI components that Docs SDK provides built in can simply be removed. Adjacent import lines
        // parse as one block, so every line of it must be such an import, and each is removed.
        const lines = bodyLines.slice(construct.line! - bodyLine, (construct.endLine ?? construct.line!) - bodyLine + 1)
          .map((text, index) => ({ text, line: construct.line! + index })).filter(item => item.text.trim())
        const imports = lines.map(item => ({ ...item, names: /^import\s*\{([\w\s,]+)\}\s*from\s*["']fumadocs-ui\/components(?:\/[\w/-]+)?["'];?\s*$/
          .exec(item.text)?.[1]?.split(",").map(name => name.trim()).filter(Boolean) }))
        if (imports.length && imports.every(item => item.names?.length
          && item.names.every(name => (semanticComponents as readonly string[]).includes(name)))) {
          construct.supported = true
          for (const item of imports) diagnostics.push({ code: "MIGRATE_IMPORT_REMOVED", severity: "info", source: sourceFile, line: item.line,
            message: `${item.names!.join(", ")} ${item.names!.length === 1 ? "is" : "are"} built into Docs SDK; the import is removed.`,
            fix: { line: item.line, from: item.text, to: "" } })
        }
      }
      for (const construct of constructs.filter(item => !item.supported)) diagnostics.push({ code: "MIGRATE_MDX", severity: "error",
        source: sourceFile, line: construct.line, message: construct.kind === "jsx"
          ? `<${construct.name}> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component.`
          : `${construct.kind === "esm" ? "Import or export" : "Expression"} ${JSON.stringify(construct.name)} cannot run in Docs SDK content. Remove it.` })
      pages.push({ scope, id, title, ...(fields.description ? { description: fields.description } : {}), file: sourceFile, bodyLine, oldUrl, route: `/${scope}/${id}/`, group: section, constructs })
    }
  }
  await folder("", "Docs")

  // Fumadocs links omit extensions and may be relative to the page URL; Docs SDK links name the source file.
  const byUrl = new Map(pages.map(page => [page.oldUrl, page]))
  for (const page of pages) {
    const body = (await readFile(resolve(root, page.file), "utf8")).split("\n").slice(page.bodyLine - 1).join("\n")
    for (const { url, line, image } of markdownLinks(body, { mdx: page.file.endsWith(".mdx"), lineOffset: page.bodyLine - 1 })) {
      const index = (line ?? page.bodyLine) - 1
      if (/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(url)) continue
      if (image) {
        // Fumadocs serves images from the Next.js app's public/ folder; Docs SDK serves them from this project's public/.
        const [path] = url.split(/[?#]/) as [string]
        diagnostics.push(path.startsWith("/")
          ? { code: "MIGRATE_ASSET", severity: "warning", source: page.file, line: index + 1,
            message: `Image ${path} comes from the Fumadocs app's public/ folder. Copy it to public${path} here, or the build reports a broken image.` }
          : { code: "MIGRATE_ASSET_RELATIVE", severity: "error", source: page.file, line: index + 1,
            message: `Image ${url} is relative to the page. Move it into public/ and link it by its site path, such as /images/${posix.basename(path)}.` })
        continue
      }
      const [path] = url.split(/[?#]/) as [string]
      const target = path.startsWith("/") ? path.replace(/\/$/, "") : posix.normalize(posix.join(page.oldUrl, page.oldUrl.endsWith("/") ? "" : "..", path)).replace(/\/$/, "")
      const found = byUrl.get(target) ?? byUrl.get(target.replace(/\/index$/, ""))
      const to = found && posix.relative(posix.dirname(page.file), found.file)
      diagnostics.push(found && to
        ? { code: "MIGRATE_LINK", severity: "warning", source: page.file, line: index + 1,
          message: `Link ${url} should point to the source file: ${to}.`, fix: { line: index + 1, from: url, to } }
        : { code: "MIGRATE_LINK_UNKNOWN", severity: "error", source: page.file, line: index + 1, message: `Link ${url} matches no migrated page.` })
    }
  }

  const ids = new Map<string, string>()
  for (const page of pages) {
    const key = `${page.scope}/${page.id}`
    if (ids.has(key)) diagnostics.push({ code: "MIGRATE_DUPLICATE", severity: "error", source: page.file,
      message: `${page.file} and ${ids.get(key)} both become ${key}.` })
    else ids.set(key, page.file)
  }
  const needsWork = new Set(diagnostics.filter(item => item.severity === "error").map(item => item.source))
  const order = { error: 0, warning: 1, info: 2 }
  return {
    from: "fumadocs" as const, source,
    summary: { pages: pages.length, ready: pages.filter(page => !needsWork.has(page.file)).length, needsWork: pages.filter(page => needsWork.has(page.file)).length,
      errors: diagnostics.filter(item => item.severity === "error").length, warnings: diagnostics.filter(item => item.severity === "warning").length },
    pages,
    redirects: pages.filter(page => page.oldUrl + "/" !== page.route).map(page => ({ from: page.oldUrl, to: page.route })),
    diagnostics: diagnostics.sort((left, right) => order[left.severity] - order[right.severity]
      || (left.source < right.source ? -1 : left.source > right.source ? 1 : (left.line ?? 0) - (right.line ?? 0))),
  }
}

/**
 * Write the ready pages of a migration plan as discovered pages: each at `content/pages/<scope>/<id>`, with its title
 * and description as frontmatter and link fixes applied, plus a `_meta.json` per folder keeping the Fumadocs order,
 * so nothing has to be registered. Pages with errors are skipped, and so are pages linking to them, since they would
 * not compile. Redirects for moved URLs go to `redirects.ts` in the same folder. Everything is staged under .docs-sdk
 * and moved into place with one directory rename into a target that must not exist, so a failure leaves nothing
 * behind and a repeat refuses instead of overwriting.
 */
export async function applyFumadocs(root: string, options: { source?: string; scope?: string; target?: string }) {
  const plan = await migrateFumadocs(root, options)
  const base = options.scope ?? "docs"
  const expected = `content/pages/${base}`
  const target = posix.normalize(options.target ?? expected).replace(/\/$/, "")
  if (target !== expected)
    throw new DocsError("DOCS_OPERATION_INPUT", `Migrated pages are found by their folder, so write them to ${expected} (the scope's folder under content/pages).`,
      { field: "input.target" })
  const absolute = resolve(root, target)
  if (await lstat(absolute).then(() => true, () => false))
    throw new DocsError("DOCS_WRITE_CONFLICT", `${target} already exists; migration writes only into a new folder.`, { source: target })

  const failing = new Set(plan.diagnostics.filter(item => item.severity === "error").map(item => item.source))
  const fixes = (file: string) => plan.diagnostics.filter(item => item.source === file && item.fix).map(item => item.fix!)
  const linked = (file: string) => plan.diagnostics.filter(item => item.source === file && item.code === "MIGRATE_LINK" && item.fix)
    .map(item => posix.normalize(posix.join(posix.dirname(file), item.fix!.to.replace(/[?#].*$/, ""))))
  let ready = plan.pages.filter(page => !failing.has(page.file))
  const skipped = plan.pages.filter(page => failing.has(page.file)).map(page => ({ file: page.file, reason: "has errors" }))
  for (let changed = true; changed;) {
    changed = false
    const files = new Set(ready.map(page => page.file))
    for (const page of ready) {
      const missing = linked(page.file).find(file => !files.has(file))
      if (missing) {
        skipped.push({ file: page.file, reason: `links to ${missing}, which is not migrated` })
        ready = ready.filter(item => item !== page)
        changed = true
        break
      }
    }
  }

  // Fumadocs URLs have no trailing slash; Docs SDK routes do, so a redirect is only needed when the path changed.
  const redirects = plan.redirects.filter(redirect => ready.some(page => page.route === redirect.to))
    .map(redirect => ({ from: redirect.from.endsWith("/") ? redirect.from : `${redirect.from}/`, to: redirect.to }))
    .filter(redirect => redirect.from !== redirect.to)
  /** Where a page is written, relative to the target: its scope below the base, then its ID. */
  const local = (page: MigratedPage) => posix.join(page.scope.slice(base.length + 1), `${page.id}${posix.extname(page.file)}`)
  const byFile = new Map(ready.map(page => [page.file, page]))
  // A fixed link names the linked page's source file; aim it at where that page is written instead.
  const retarget = (page: MigratedPage, to: string) => {
    const [path, suffix] = /^([^?#]*)(.*)$/.exec(to)!.slice(1) as [string, string]
    const linkedPage = byFile.get(posix.normalize(posix.join(posix.dirname(page.file), path)))
    if (!linkedPage) return to
    const relativePath = posix.relative(posix.dirname(local(page)), local(linkedPage))
    return relativePath + suffix
  }
  await mkdir(resolve(root, ".docs-sdk"), { recursive: true })
  const stage = await mkdtemp(resolve(root, ".docs-sdk/migrate-"))
  try {
    const order = new Map<string, string[]>()
    const note = (folder: string, name: string) => {
      const names = order.get(folder) ?? []
      if (!names.includes(name)) names.push(name)
      order.set(folder, names)
    }
    for (const page of ready) {
      const lines = (await readFile(resolve(root, page.file), "utf8")).split("\n")
      // A fix whose from is the whole line replaces the line (a removed import); otherwise it rewrites a link target:
      // an inline link, a link definition, or a Card's href.
      for (const fix of fixes(page.file)) {
        const line = lines[fix.line - 1]!
        const to = retarget(page, fix.to)
        const forms = [[`](${fix.from}`, `](${to}`], [`]: ${fix.from}`, `]: ${to}`],
          [`href="${fix.from}"`, `href="${to}"`], [`href='${fix.from}'`, `href='${to}'`]] as const
        const form = forms.find(([from]) => line.includes(from))
        lines[fix.line - 1] = line === fix.from ? fix.to : form ? line.replace(form[0], form[1]) : line
      }
      const head = ["---", `title: ${JSON.stringify(page.title)}`, ...page.description ? [`description: ${JSON.stringify(page.description)}`] : [], "---", ""]
      const output = resolve(stage, local(page))
      await mkdir(dirname(output), { recursive: true })
      await writeFile(output, head.join("\n") + lines.slice(page.bodyLine - 1).join("\n").replace(/^\s*\n/, ""))
      // Keep the Fumadocs order: each folder lists its pages and subfolders as they first appear.
      const parts = local(page).split("/")
      for (let depth = 0; depth < parts.length; depth++)
        note(parts.slice(0, depth).join("/"), depth === parts.length - 1 ? page.id : parts[depth]!)
    }
    for (const [folder, names] of order)
      await writeFile(resolve(stage, folder, "_meta.json"), JSON.stringify({ pages: names }, null, 2) + "\n")
    await writeFile(resolve(stage, "redirects.ts"), [
      `// Generated by docs migrate fumadocs from ${plan.source}. Spread migratedRedirects into the redirects export of`,
      "// content/project.ts, so the old URLs keep working.",
      "export const migratedRedirects = [", ...redirects.map(redirect => `  ${JSON.stringify(redirect).replace(/":/g, '": ')},`), "]", ""].join("\n"))
    await mkdir(dirname(absolute), { recursive: true })
    await rename(stage, absolute)
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
  return {
    status: "applied" as const, target,
    written: [...ready.map(page => posix.join(target, local(page))), ...[...new Set(ready.map(page => posix.dirname(local(page))))]
      .map(folder => posix.join(target, folder, "_meta.json")), posix.join(target, "redirects.ts")],
    skipped,
    next: `The pages are found in ${target} without registration. Add import { migratedRedirects } from "./pages/${base}/redirects.ts" `
      + "to content/project.ts, spread ...migratedRedirects into redirects, then run docs build.",
    redirects,
  }
}

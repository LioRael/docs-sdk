import { posix, resolve, sep } from "node:path"
import { readFile, realpath, stat } from "node:fs/promises"
import { DocsError, parsePageFrontmatter, type NavigationDefinition } from "@docs-sdk-dev/core"
import type { MigratedPage, MigrationDiagnostic } from "./migrate.js"

type Reader = (path: string) => Promise<string | undefined>
function local(value: unknown, field: string): string {
  if (
    typeof value !== "string" ||
    !value ||
    posix.isAbsolute(value) ||
    /[\\?#\x00-\x1f]/.test(value) ||
    value.split("/").includes("..")
  )
    throw new DocsError("DOCS_MIGRATION_SOURCE", "Expected a relative Git Sync path.", {
      source: ".gitbook.yaml",
      field,
    })
  return posix.normalize(value).replace(/\/$/, "") || "."
}
export async function gitbookSettings(read: Reader, source?: string) {
  const config = posix.join(source ?? ".", ".gitbook.yaml")
  const raw = await read(config)
  const settings =
    raw === undefined ? {} : parsePageFrontmatter(["---", ...raw.split("\n"), "---"], config).values
  const structure = settings.structure as Record<string, unknown> | undefined
  const aliases = Object.entries(settings.redirects ?? {}).map(([from, to]) => ({
    from: local(from, "redirects"),
    to: local(to, "redirects"),
  }))
  return {
    root: posix.join(source ?? ".", local(settings.root ?? ".", "root")),
    aliases,
    requiresSummary: structure?.summary !== undefined,
    summary: local(structure?.summary ?? "SUMMARY.md", "structure.summary"),
    readme: local(structure?.readme ?? "README.md", "structure.readme"),
  }
}
interface SummaryItem {
  file?: string
  href?: string
  label: string
  group: string[]
  line: number
}
export async function gitbookSummary(
  root: string,
  path: string,
  read: Reader,
  diagnostics: MigrationDiagnostic[],
  required = false,
) {
  const file = posix.join(root, path)
  const text = await read(file)
  if (text === undefined) {
    if (required)
      throw new DocsError(
        "DOCS_MIGRATION_SOURCE",
        "The configured Git Sync table of contents is missing.",
        { source: file },
      )
    return { file, entries: [] as SummaryItem[], inferred: true }
  }
  const entries: SummaryItem[] = []
  const parents: { indent: number; label: string }[] = []
  let heading: string[] = []
  for (const [index, line] of text.split("\n").entries()) {
    if (!line.trim()) continue
    const title = /^(#{1,6})\s+(.+?)\s*$/.exec(line)
    if (title) {
      heading = title[1]!.length === 1 ? [] : [title[2]!]
      parents.length = 0
      continue
    }
    const link = /^(\s*)[-+*]\s+\[([^\]]+)\]\((?:<([^>]+)>|([^\s)]+))(?:\s+"([^"]*)")?\)\s*$/.exec(
      line,
    )
    if (!link) {
      diagnostics.push({
        code: "MIGRATE_NAVIGATION_REVIEW",
        severity: "warning",
        source: file,
        line: index + 1,
        message: "Review this table-of-contents entry.",
      })
      continue
    }
    const indent = link[1]!.replaceAll("\t", "    ").length
    while (parents.length && parents.at(-1)!.indent >= indent) parents.pop()
    const label = link[5] || link[2]!,
      href = link[3] ?? link[4]!
    const group = [...heading, ...parents.map((parent) => parent.label)]
    if (/^https?:\/\//i.test(href)) entries.push({ href, label, group, line: index + 1 })
    else {
      const page = local(decodeURIComponent(href), "summary.link")
      entries.push({ file: posix.join(posix.dirname(file), page), label, group, line: index + 1 })
    }
    parents.push({ indent, label })
  }
  return { file, entries, inferred: false }
}
export function gitbookNavigation(
  summary: Awaited<ReturnType<typeof gitbookSummary>>,
  pages: readonly MigratedPage[],
  diagnostics: MigrationDiagnostic[],
) {
  if (summary.inferred)
    return pages.map((page) => ({
      kind: "document" as const,
      ref: { scope: page.scope, id: page.id },
    }))
  const nodes: NavigationDefinition[] = []
  const groups = new Map<string, NavigationDefinition[]>()
  for (const entry of summary.entries) {
    let parent = nodes
    for (let i = 0; i < entry.group.length; i++) {
      const key = JSON.stringify(entry.group.slice(0, i + 1))
      let children = groups.get(key)
      if (!children) {
        children = []
        groups.set(key, children)
        parent.push({ kind: "group", label: entry.group[i]!, children })
      }
      parent = children
    }
    const page = pages.find((page) => page.file === entry.file)
    if (page)
      parent.push({ kind: "document", ref: { scope: page.scope, id: page.id }, title: entry.label })
    else if (entry.href) parent.push({ kind: "link", label: entry.label, href: entry.href })
    else
      diagnostics.push({
        code: "MIGRATE_NAVIGATION_REVIEW",
        severity: "warning",
        source: summary.file,
        line: entry.line,
        message: "No ready page for " + entry.file,
      })
  }
  return nodes
}

/** Only explicitly linked Git Sync assets are captured. Reject filesystem links and escaping paths. */
export async function gitbookAsset(root: string, source: string, page: string, href: string) {
  const url = href.split(/[?#]/, 1)[0]!
  if (!url || /%(2f|5c)/i.test(url)) return
  let path: string
  try {
    path = decodeURIComponent(url)
  } catch {
    return
  }
  const file = posix.normalize(
    path.startsWith("/") ? posix.join(source, path) : posix.join(posix.dirname(page), path),
  )
  const rel = posix.relative(source, file)
  if (!rel.startsWith(".gitbook/assets/") || /[\\\x00-\x1f]/.test(rel)) return
  const base = await realpath(root),
    absolute = resolve(base, file)
  if (
    !absolute.startsWith(base + sep) ||
    (await realpath(absolute).catch(() => undefined)) !== absolute ||
    !(await stat(absolute)).isFile()
  )
    return
  return { file, bytes: await readFile(absolute) }
}

/** Translate Git Sync's literal image markup before Markdown link ranges are measured. */
export function gitbookImages(
  lines: string[],
  start: number,
  file: string,
  diagnostics: MigrationDiagnostic[],
) {
  let fence = ""
  for (let i = start; i < lines.length; i++) {
    const line = lines[i]!
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (marker) {
      if (!fence) fence = marker
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = ""
      continue
    }
    if (fence || !/<img\b/i.test(line)) continue
    const normalized = line
      .replace(/<img\s+([^<>]+?)\s*\/?>/gi, (token, raw: string) => {
        const attrs = new Map<string, string>()
        const rest = raw.replace(
          /([\w-]+)\s*=\s*(["'])(.*?)\2/g,
          (_, key: string, _quote: string, value: string) => {
            attrs.set(key, value)
            return ""
          },
        )
        if (
          rest.trim() ||
          [...attrs.keys()].some(
            (key) => !["src", "alt", "data-size", "class", "width", "height"].includes(key),
          )
        )
          return token
        const src = attrs.get("src"),
          alt = attrs.get("alt") ?? ""
        if (!src || /[<>\\]/.test(src)) return token
        return "![" + alt.replace(/[\\[\]]/g, "\\$&") + "](<" + src.replaceAll(" ", "%20") + ">)"
      })
      .replace(
        /<figure>\s*(!\[.*?\]\(<[^>]+>\))\s*<figcaption>(?:<p>)?([^<>]*?)(?:<\/p>)?<\/figcaption>\s*<\/figure>/gi,
        "$1 — $2",
      )
    if (/<(?:img|figure)\b/i.test(normalized)) {
      diagnostics.push({
        code: "MIGRATE_GITBOOK_IMAGE",
        severity: "error",
        source: file,
        line: i + 1,
        message: "Review this GitBook image or figure structure.",
      })
      continue
    }
    if (normalized !== line) {
      diagnostics.push({
        code: "MIGRATE_GITBOOK_IMAGE",
        severity: "warning",
        source: file,
        line: i + 1,
        message:
          "Preserve the image, alt text and caption. GitBook-specific sizing or display styles require review.",
        fix: { line: i + 1, from: line, to: normalized },
      })
      lines[i] = normalized
    }
  }
}

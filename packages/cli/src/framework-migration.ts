import { posix } from "node:path"
import type { MigrationDiagnostic } from "./migrate.js"

export const migrationFrameworks = [
  "fumadocs",
  "mintlify",
  "docusaurus",
  "starlight",
  "vitepress",
  "nextra",
  "gitbook",
  "lenso",
] as const
export type MigrationFramework = (typeof migrationFrameworks)[number]
export const defaultContentDirectory: Record<MigrationFramework, string> = {
  fumadocs: "content/docs",
  mintlify: "docs",
  docusaurus: "docs",
  starlight: "src/content/docs",
  vitepress: "docs",
  nextra: "content",
  gitbook: ".",
  lenso: ".",
}

export function sourceUrl(
  framework: MigrationFramework,
  base: string,
  folder: string,
  filename: string,
  meta: Record<string, unknown>,
) {
  const name = framework === "docusaurus" ? filename.replace(/^\d+[-_.]/, "") : filename
  const parts = folder.split("/").filter(Boolean)
  if (framework === "gitbook" && filename.toLowerCase() === "readme")
    return posix.join("/", base, ...parts)
  if (framework === "nextra" && filename === "page")
    return posix.join("/", base, ...parts.filter((part) => !/^\(.*\)$/.test(part)))
  if ((framework === "docusaurus" || framework === "starlight") && typeof meta.slug === "string") {
    return posix.join(
      "/",
      base,
      meta.slug.startsWith("/") || framework === "starlight" ? "" : folder,
      meta.slug,
    )
  }
  return posix.join("/", base, ...parts, name === "index" ? "" : name)
}

/** Apply literal source syntax only to authored lines, leaving example fences untouched. */
export function frameworkFixes(
  framework: MigrationFramework,
  file: string,
  lines: string[],
  start: number,
  meta: Record<string, unknown>,
  report: MigrationDiagnostic[],
) {
  function issue(
    code: string,
    severity: MigrationDiagnostic["severity"],
    line: number,
    message: string,
    to?: string,
  ) {
    const from = lines[line - 1]!
    report.push({
      code,
      severity,
      source: file,
      line,
      message,
      ...(to !== undefined && { fix: { line, from, to } }),
    })
  }
  const fieldLine = (name: string) =>
    Math.max(1, 1 + lines.slice(0, start).findIndex((line) => line.startsWith(name + ":")))
  for (const key of ["draft", "unlisted", "hidden"])
    if (meta[key] === true)
      issue(
        "MIGRATE_VISIBILITY",
        "error",
        fieldLine(key),
        "Review source visibility before publishing " + key + " content.",
      )
  if (meta.layout || meta.hero || meta.template === "splash")
    issue(
      "MIGRATE_LAYOUT",
      "error",
      fieldLine(meta.hero ? "hero" : meta.layout ? "layout" : "template"),
      "The source layout contributes content or behavior that needs a host projection.",
    )
  let fence = "",
    container: { kind: string; start: number } | undefined
  for (let i = start; i < lines.length; i++) {
    const line = lines[i]!
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    const outside = !fence
    if (marker) {
      if (!fence) fence = marker
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = ""
    }
    if (framework === "gitbook" && outside && !marker) {
      const open = /^\s*\{%\s*hint\s+style=["'](info|warning|danger|success)["']\s*%\}\s*$/.exec(
        line,
      )
      if (open && !container) {
        container = { kind: "hint", start: i + 1 }
        issue(
          "MIGRATE_CONTAINER",
          "info",
          i + 1,
          "Preserve the GitBook hint label and content.",
          "> **" + open[1] + "**",
        )
        continue
      }
      if (container && /^\s*\{%\s*endhint\s*%\}\s*$/.test(line)) {
        issue("MIGRATE_CONTAINER", "info", i + 1, "End GitBook hint.", "")
        container = undefined
        continue
      }
      const embed = /^\s*\{%\s*embed\s+url="(https?:\/\/[^"<>\s]+)"\s*%\}\s*$/.exec(line)
      if (embed) {
        const url = embed[1]!.replaceAll("\\#", "#")
        issue(
          "MIGRATE_GITBOOK_EMBED",
          "warning",
          i + 1,
          "The portable page links to the embed. Its external interactive UI stays on the original host.",
          "<" + url + ">",
        )
        continue
      }
      const reference = /^\s*\{%\s*page-ref\s+page="([^"<>\s]+\.md(?:#[\w-]+)?)"\s*%\}\s*$/.exec(
        line,
      )
      if (reference) {
        issue(
          "MIGRATE_GITBOOK_PAGE",
          "info",
          i + 1,
          "Preserve the local page reference.",
          "[" + reference[1] + "](<" + reference[1] + ">)",
        )
        continue
      }
      if (/\{%|\{\{/.test(line)) {
        issue(
          "MIGRATE_DIRECTIVE",
          "error",
          i + 1,
          "Review this unsupported GitBook directive or variable.",
        )
        continue
      }
      const anchor =
        /^(#{1,6}\s+.*?)\s+(?:\{#([\w-]+)\}|<a\s+(?:href=["']#[^"']+["']\s+)?(?:id|name)=["']([\w-]+)["'](?:\s+href=["']#[^"']+["'])?\s*><\/a>)\s*$/.exec(
          line,
        )
      if (anchor) {
        issue(
          "MIGRATE_ANCHOR",
          "info",
          i + 1,
          "Keep the GitBook heading anchor.",
          anchor[1] + " [#" + (anchor[2] ?? anchor[3]) + "]",
        )
        continue
      }
    }
    if (container) {
      if (outside && /^\s*:::\s*$/.test(line)) {
        issue("MIGRATE_CONTAINER", "info", i + 1, "End the labeled Markdown quotation.", "")
        container = undefined
      } else if (outside && /^\s*:::\s*\w/.test(line))
        issue("MIGRATE_DIRECTIVE", "error", i + 1, "Review nested source containers.")
      else
        issue("MIGRATE_CONTAINER", "info", i + 1, "Preserve container body content.", "> " + line)
      continue
    }
    if (marker || !outside) continue
    const opening = /^\s*:::\s*(info|tip|note|warning|caution|danger|details)(?:\s+(.+))?\s*$/.exec(
      line,
    )
    if (opening && (framework === "vitepress" || framework === "docusaurus")) {
      container = { kind: opening[1]!, start: i + 1 }
      const title = opening[2] ?? opening[1]!
      issue(
        "MIGRATE_CONTAINER",
        "warning",
        i + 1,
        "Preserve the labeled content as a quotation. Framework styling and collapse behavior require a host.",
        "> **" + title + "**",
      )
      continue
    }
    const heading = /^(#{1,6}\s+.+?)\s*\{#([\w.-]+)\}\s*$/.exec(line)
    if (heading && heading[2]!.includes("."))
      issue(
        "MIGRATE_ANCHOR",
        "error",
        i + 1,
        "The original heading ID requires an explicit host anchor.",
      )
    else if (heading && (framework === "docusaurus" || framework === "vitepress"))
      issue(
        "MIGRATE_ANCHOR",
        "info",
        i + 1,
        "Preserve the authored heading ID.",
        heading[1] + " [#" + heading[2] + "]",
      )
    if ((framework === "docusaurus" || framework === "vitepress") && /^\s*:::\s*\w/.test(line))
      issue(
        "MIGRATE_DIRECTIVE",
        "error",
        i + 1,
        "Convert the framework container to a documented Docs SDK block.",
      )
    if (framework === "vitepress" && /<%[=-]?/.test(line))
      issue("MIGRATE_RUNTIME", "error", i + 1, "Render this scaffold template before migrating it.")
    if (
      framework === "vitepress" &&
      /(?:^\s*<(?:script|template|style)\b|\{\{.+?\}\}|^\s*<!--\s*@include:|^\s*<<<)/.test(line)
    )
      issue(
        "MIGRATE_RUNTIME",
        "error",
        i + 1,
        "This Vue expression or source include needs a captured static projection.",
      )
  }
  if (container)
    issue(
      "MIGRATE_DIRECTIVE",
      "error",
      container.start,
      "The source container has no closing delimiter.",
    )
}

type Page = import("./migrate.js").MigratedPage
type Nav = import("@docs-sdk-dev/core").NavigationDefinition
type Ast = import("acorn").Node
type Obj = Record<string, unknown>
const object = (value: unknown): value is Obj =>
  value !== null && typeof value === "object" && !Array.isArray(value)

/** Extract a literal array/object subtree, without loading any upstream configuration module. */
async function configValue(text: string, property?: string): Promise<unknown> {
  const { parse } = await import("acorn")
  function value(node: Ast): unknown {
    if (node.type === "Literal" && "value" in node) return node.value
    if (node.type === "ArrayExpression" && "elements" in node)
      return (node.elements as Ast[]).map(value)
    if (node.type === "ObjectExpression" && "properties" in node)
      return Object.fromEntries(
        (node.properties as Ast[]).map((entry) => {
          if (
            entry.type !== "Property" ||
            !("key" in entry) ||
            !("value" in entry) ||
            ("computed" in entry && entry.computed)
          )
            throw Error()
          const key = entry.key as Ast
          const name = "name" in key ? key.name : value(key)
          if (typeof name !== "string") throw Error()
          return [name, value(entry.value as Ast)]
        }),
      )
    throw Error()
  }
  const program = parse(text, { ecmaVersion: "latest", sourceType: "module" })
  if (!property) {
    const decl = program.body.find((statement) => statement.type === "ExportDefaultDeclaration")
    if (decl?.type === "ExportDefaultDeclaration") return value(decl.declaration)
    throw Error()
  }
  const matches: Ast[] = []
  function visit(node: unknown) {
    if (Array.isArray(node)) {
      node.forEach(visit)
      return
    }
    if (!object(node) || typeof node.type !== "string") return
    if (
      node.type === "Property" &&
      object(node.key) &&
      (node.key.name === property || node.key.value === property) &&
      !node.computed
    )
      matches.push(node.value as Ast)
    else Object.values(node).forEach(visit)
  }
  visit(program)
  if (matches.length !== 1) throw Error()
  return value(matches[0]!)
}

export async function frameworkNavigation(
  framework: MigrationFramework,
  pages: readonly Page[],
  source: string,
  read: (path: string) => Promise<string | undefined>,
  meta: (page: Page) => Record<string, unknown>,
  report: MigrationDiagnostic[],
) {
  const navigation: Nav[] = []
  const groupChildren = new Map<string, Nav[]>()
  function childrenAt(group: string | readonly string[]) {
    const path = typeof group === "string" ? [group] : group
    let children = navigation
    for (let depth = 0; depth < path.length; depth++) {
      const key = JSON.stringify(path.slice(0, depth + 1))
      let nested = groupChildren.get(key)
      if (!nested) {
        nested = []
        children.push({ kind: "group", label: path[depth]!, children: nested })
        groupChildren.set(key, nested)
      }
      children = nested
    }
    return children
  }
  const placed = new Set<string>()
  function add(page: Page, group: string | readonly string[], label?: string) {
    if (placed.has(page.file)) return
    placed.add(page.file)
    const children = childrenAt(group)
    const title = label || meta(page).sidebar_label
    children.push({
      kind: "document",
      ref: { scope: page.scope, id: page.id },
      ...(typeof title === "string" && { title }),
    })
  }
  const paths: string[] = []
  for (let dir = source; ; dir = posix.dirname(dir)) {
    const names =
      framework === "mintlify"
        ? ["docs.json", "mint.json"]
        : framework === "starlight"
          ? ["astro.config.mjs", "astro.config.js", "astro.config.ts"]
          : framework === "vitepress"
            ? [
                ".vitepress/config.mts",
                ".vitepress/config.ts",
                ".vitepress/config.js",
                ".vitepress/config.mjs",
                ".vitepress/config/index.ts",
              ]
            : framework === "nextra"
              ? ["_meta.global.ts", "_meta.global.js", "_meta.json", "_meta.js", "_meta.ts"]
              : ["sidebars.ts", "sidebars.js"]
    paths.push(...names.map((name) => posix.join(dir, name)))
    if (dir === ".") break
  }
  const warn = (file: string, message: string) =>
    report.push({
      severity: "warning",
      code: "MIGRATE_NAVIGATION_REVIEW",
      source: file,
      line: 1,
      message,
    })
  let found = false
  for (const path of paths) {
    const text = await read(path)
    if (text === undefined) continue
    found = true
    try {
      if (framework === "docusaurus") {
        warn(
          path,
          "Review explicit sidebar configuration. File order and category metadata are available in the generated view.",
        )
        break
      }
      if (framework === "mintlify") {
        const config = JSON.parse(text) as { navigation?: unknown }
        const root = posix.dirname(path)
        function walk(item: unknown, group: readonly string[]) {
          if (typeof item === "string") {
            const page = pages.find(
              (page) => posix.relative(root, page.file).replace(/\.mdx?$/, "") === item,
            )
            if (page) add(page, group)
          } else if (Array.isArray(item)) item.forEach((entry) => walk(entry, group))
          else if (object(item)) {
            const label = [item.tab, item.group].find((label) => typeof label === "string") as
              string | undefined
            for (const key of [
              "tabs",
              "groups",
              "pages",
              "anchors",
              "dropdowns",
              "versions",
              "languages",
            ])
              if (item[key]) walk(item[key], label ? [...group, label] : group)
          }
        }
        walk(config.navigation, [])
      } else if (framework === "nextra") {
        const config = path.endsWith(".json")
          ? (JSON.parse(text) as unknown)
          : await configValue(text)
        if (!object(config)) throw Error()
        function walk(item: Obj, prefix: string, group: string) {
          for (const [key, data] of Object.entries(item)) {
            if (object(data) && typeof data.href === "string") {
              if (/^https?:\/\//.test(data.href)) {
                const children = childrenAt(group)
                children.push({
                  kind: "link",
                  label: typeof data.title === "string" ? data.title : key,
                  href: data.href,
                })
              } else warn(path, "Review the navigation link " + data.href + ".")
              continue
            }
            if (key.startsWith("_")) continue
            const part = posix.join(prefix, key === "index" ? "" : key)
            const label =
              typeof data === "string"
                ? data
                : object(data) && typeof data.title === "string"
                  ? data.title
                  : undefined
            const page = pages.find((p) => p.oldUrl.replace(/\/$/, "") === part.replace(/\/$/, ""))
            if (page) add(page, group, label)
            if (object(data) && object(data.items)) walk(data.items, part, label ?? group)
          }
        }
        walk(config, "/", "Docs")
      } else {
        const sidebar = await configValue(text, "sidebar")
        function walk(item: unknown, group: string) {
          if (Array.isArray(item)) {
            item.forEach((entry) => walk(entry, group))
            return
          }
          if (!object(item)) return
          const label =
            typeof item.label === "string"
              ? item.label
              : typeof item.text === "string"
                ? item.text
                : group
          const link =
            typeof item.slug === "string"
              ? item.slug
              : typeof item.link === "string"
                ? item.link
                : undefined
          if (link) {
            const clean = (path: string) => path.replace(/^\/|\/$|\.html$/g, "")
            const page = pages.find(
              (p) =>
                clean(p.oldUrl) === clean(link) ||
                posix.relative(source, p.file).replace(/\.mdx?$/, "") === clean(link),
            )
            if (page) add(page, group, label)
          }
          if (object(item.autogenerate) && typeof item.autogenerate.directory === "string")
            for (const page of pages)
              if (posix.relative(source, page.file).startsWith(item.autogenerate.directory + "/"))
                add(page, label)
          if (item.items) walk(item.items, label)
        }
        walk(sidebar, "Docs")
      }
    } catch {
      warn(
        path,
        "Navigation is computed or uses unsupported syntax. Review the generated file-based placements.",
      )
    }
    break
  }
  if (!found && framework !== "docusaurus")
    warn(
      source,
      "No supported static navigation declaration was found. Review the file-based placements.",
    )
  const rank = (page: Page) => Number(meta(page).sidebar_position ?? 0)
  for (const page of [...pages].sort((a, b) => rank(a) - rank(b))) {
    const folder = posix.dirname(page.file)
    let label = page.group
    if (framework === "docusaurus") {
      const category = posix.join(folder, "_category_.json")
      const text = await read(category)
      if (text)
        try {
          label = (JSON.parse(text) as { label?: string }).label ?? label
        } catch {
          warn(category, "Invalid Docusaurus category metadata.")
        }
    }
    add(page, label)
  }
  return navigation
}

export async function viteCleanUrls(
  source: string,
  read: (path: string) => Promise<string | undefined>,
  report: MigrationDiagnostic[],
) {
  for (let dir = source; ; dir = posix.dirname(dir)) {
    for (const name of ["config.mts", "config.ts", "config.js", "config.mjs", "config/index.ts"]) {
      let path = posix.join(dir, ".vitepress", name)
      let text = await read(path)
      if (text === undefined) continue
      // Official VitePress uses an exported shared configuration spread into config/index.ts.
      if (!/\bcleanUrls\s*:/.test(text)) {
        const imported = [
          ...text.matchAll(/import\s*\{\s*(\w+)\s*\}\s*from\s*['"](\.\/[\w-]+)['"]/g),
        ].filter(([, key]) => new RegExp("\\.\\.\\." + key + "\\s*[,}]").test(text!))
        for (const [, key, relative] of imported) {
          const candidate = posix.join(posix.dirname(path), relative! + ".ts")
          const module = await read(candidate)
          if (
            module &&
            new RegExp("export\\s+const\\s+" + key + "\\s*=").test(module) &&
            /\bcleanUrls\s*:/.test(module)
          ) {
            text = module
            path = candidate
            break
          }
        }
      }
      if (!/\bcleanUrls\s*:/.test(text)) return false
      try {
        let value: unknown
        try {
          value = await configValue(text, "cleanUrls")
        } catch {
          // Parse the named property expression only when TS-only syntax elsewhere prevents reading the JS module.
          const { tokenizer } = await import("acorn")
          const tokens = [...tokenizer(text, { ecmaVersion: "latest", sourceType: "module" })]
          const keys = tokens
            .map((token, index) =>
              text.slice(token.start, token.end) === "cleanUrls" &&
              tokens[index + 1]?.type.label === ":"
                ? index
                : -1,
            )
            .filter((index) => index >= 0)
          if (keys.length === 1) {
            const index = keys[0]!
            const literal = tokens[index + 2]?.type.label
            if (
              (literal === "true" || literal === "false") &&
              [",", "}"].includes(tokens[index + 3]?.type.label ?? "")
            )
              value = literal === "true"
          }
        }
        if (typeof value === "boolean") return value
      } catch {
        /* Report the host-owned configuration. */
      }
      report.push({
        code: "MIGRATE_ROUTE_POLICY",
        severity: "warning",
        source: path,
        line: 1,
        message:
          "Review computed cleanUrls. The proposed legacy URLs use the default .html extension.",
      })
      return false
    }
    if (dir === ".") return false
  }
}

/** Normalize only literal Starlight elements and imports identified by the MDX syntax tree. */
export function starlightComponents(
  body: string,
  constructs: readonly import("@docs-sdk-dev/core").MdxConstruct[],
  offset: number,
  file: string,
  diagnostics: MigrationDiagnostic[],
) {
  const lines = body.split("\n")
  const supported = new Set(["Steps", "FileTree", "Tabs", "TabItem"])
  const imported = new Set<string>()
  for (const node of constructs.filter((c) => c.kind === "esm")) {
    if (!node.line) continue
    for (let line = node.line; line <= (node.endLine ?? node.line); line++) {
      const index = line - offset - 1
      const match =
        /^\s*import\s*\{([\w,\s]+)\}\s*from\s*['"]@astrojs\/starlight\/components['"];?\s*$/.exec(
          lines[index]!,
        )
      if (!match) continue
      const names = match[1]!
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
      if (!names.length || names.some((name) => !supported.has(name))) continue
      names.forEach((name) => imported.add(name))
      lines[index] = ""
    }
  }
  if (!imported.size) return body
  for (const node of constructs.filter((c) => c.kind === "jsx" && imported.has(c.name))) {
    if (!node.line || !node.endLine || node.line === node.endLine) continue
    const start = node.line - offset - 1,
      end = node.endLine - offset - 1
    const open = lines[start]!,
      close = lines[end]!
    if (close.trim() !== "</" + node.name + ">") continue
    let message: string
    if (
      (node.name === "Steps" || node.name === "FileTree") &&
      open.trim() === "<" + node.name + ">"
    ) {
      lines[start] = lines[end] = ""
      message =
        "Keep the authored Markdown list. The source component’s visual markers are omitted."
    } else if (
      node.name === "Tabs" &&
      /^<Tabs(?:\s+syncKey=(?:"[^"]*"|'[^']*'))?\s*>$/.test(open.trim())
    ) {
      lines[start] = open.replace(/<Tabs.*>$/, "<Tabs>")
      message = "Preserve the tab panels. Cross-group selection synchronization is host-specific."
    } else if (
      node.name === "TabItem" &&
      /^<TabItem\s+label=(?:"[^"]+"|'[^']+')\s*>$/.test(open.trim())
    ) {
      lines[start] = open.replace(/<TabItem\s+label=/, "<Tab value=")
      lines[end] = close.replace("</TabItem>", "</Tab>")
      message = "Keep the tab label and body in a native tab panel."
    } else continue
    diagnostics.push({
      code: "MIGRATE_STARLIGHT_COMPONENT",
      severity: node.name === "TabItem" ? "info" : "warning",
      source: file,
      line: node.line,
      message,
    })
  }
  return lines.join("\n")
}

export function mintlifyComponents(
  body: string,
  constructs: readonly import("@docs-sdk-dev/core").MdxConstruct[],
  file: string,
  diagnostics: MigrationDiagnostic[],
) {
  const kinds = new Map([
    ["Info", "info"],
    ["Note", "note"],
    ["Warning", "warning"],
    ["Tip", "tip"],
    ["Danger", "danger"],
  ])
  const edits: { start: number; end: number; value: string }[] = []
  const esm = constructs
    .filter((node) => node.kind === "esm" && node.range)
    .map((node) => body.slice(node.range!.start, node.range!.end))
    .join("\n")
  for (const node of constructs) {
    if (node.kind !== "jsx" || !node.range || (!kinds.has(node.name) && node.name !== "CardGroup"))
      continue
    if (new RegExp("\\b" + node.name + "\\b").test(esm)) continue
    const start = node.range.start,
      end = node.range.end
    const part = body.slice(start, end)
    const type = kinds.get(node.name)
    let open: string | undefined,
      replacement: string | undefined,
      closing: string | undefined,
      reduced = false
    if (type && part.startsWith("<" + node.name + ">")) {
      open = "<" + node.name + ">"
      replacement = '<Callout type="' + type + '">'
      closing = "</Callout>"
    } else if (node.name === "CardGroup") {
      open = /^<CardGroup(?:[ \t]+cols=(?:\{\d+\}|"\d+"|'\d+'))?[ \t]*>/.exec(part)?.[0]
      replacement = "<Cards>"
      closing = "</Cards>"
      reduced = true
    }
    if (!open || !replacement || !closing || !part.endsWith("</" + node.name + ">")) continue
    edits.push(
      { start, end: start + open.length, value: replacement },
      { start: end - node.name.length - 3, end, value: closing },
    )
    diagnostics.push({
      code: "MIGRATE_MINTLIFY_COMPONENT",
      source: file,
      line: node.line,
      severity: reduced ? "warning" : "info",
      message: reduced
        ? "Preserve the card group. Column layout is host-specific."
        : "Retain the callout type and its original content.",
    })
  }
  for (const edit of edits.sort((a, b) => b.start - a.start))
    body = body.slice(0, edit.start) + edit.value + body.slice(edit.end)
  return body
}

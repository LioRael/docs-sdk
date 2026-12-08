import {
  gitbookSettings,
  gitbookSummary,
  gitbookNavigation,
  gitbookAsset,
  gitbookImages,
} from "./gitbook-migration.js"
import {
  defaultContentDirectory,
  frameworkFixes,
  frameworkNavigation,
  mintlifyComponents,
  migrationFrameworks,
  sourceUrl,
  starlightComponents,
  viteCleanUrls,
} from "./framework-migration.js"
import { isUtf8 } from "node:buffer"
import { createHash } from "node:crypto"
import {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises"
import { dirname, isAbsolute, posix, relative, resolve } from "node:path"
import {
  canonicalJson,
  DocsError,
  editionRoute,
  pageFields,
  parsePageFrontmatter,
  inspectMdx,
  markdownLinks,
  semanticComponents,
  type MdxConstruct,
} from "@docs-sdk-dev/core"

import { ignoredInput } from "@docs-sdk-dev/node/internal/project-inputs"
import { chunkOffset, utf8ChunkEnd } from "./read-chunk.js"

export interface MigrationDiagnostic {
  code: string
  severity: "error" | "warning" | "info"
  source: string
  line?: number
  message: string
  /** A mechanical fix the apply step makes: replace a link target on this line. */
  fix?: { line: number; from: string; to: string; range?: { start: number; end: number } }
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
  /** The page's language, with Fumadocs i18n. */
  locale?: string
}

/**
 * Fumadocs i18n, as its `defineI18n` declares it: the languages, the default one, whether translations are
 * `page.fr.mdx` files ("dot", the Fumadocs default) or language folders ("dir"), and which URLs hide the language
 * prefix ("never" by default, as in Fumadocs).
 */
export interface MigrationI18n {
  languages: readonly string[]
  defaultLanguage: string
  parser?: "dot" | "dir"
  hideLocale?: "always" | "default-locale" | "never"
}

const identifier = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "") || "page"

function migrationHeader(
  lines: string[],
  source: string,
  diagnostics: MigrationDiagnostic[],
  framework = "fumadocs",
) {
  try {
    const header = parsePageFrontmatter(lines, source)
    for (const [key, value] of Object.entries(header.values)) {
      if (key === "title" || key === "description") {
        if (
          (key === "title" && (value === null || typeof value === "string")) ||
          (typeof value === "string" && value.trim())
        )
          continue
        diagnostics.push({
          code: "MIGRATE_FRONTMATTER",
          severity: "error",
          source,
          line: header.line(key),
          message: `Expected non-empty text for ${key}.`,
        })
      } else if (
        ((framework === "docusaurus" && (key === "slug" || key === "id")) ||
          (framework === "starlight" && key === "slug")) &&
        typeof value === "string"
      ) {
        const line = header.line(key)
        if (line)
          diagnostics.push({
            code: "MIGRATE_SOURCE_ID",
            severity: "info",
            source,
            line,
            message: "Preserve the source " + key + " as metadata and retain its original URL.",
            fix: {
              line,
              from: lines[line - 1]!,
              to: lines[line - 1]!.replace(new RegExp("^" + key + ":"), "upstream_" + key + ":"),
            },
          })
      } else if ((pageFields as readonly string[]).includes(key)) {
        diagnostics.push({
          code: "MIGRATE_FIELD_CONFLICT",
          severity: "error",
          source,
          line: header.line(key),
          message: `Review ${key} before migration. Docs SDK assigns this field its own page semantics.`,
        })
      }
    }
    return header
  } catch (error) {
    diagnostics.push({
      code: "MIGRATE_FRONTMATTER",
      severity: "error",
      source,
      line: error instanceof DocsError ? error.location.line : 1,
      message: error instanceof Error ? error.message : String(error),
    })
    return { values: {} as Record<string, unknown>, end: 0 }
  }
}

type Meta = { title?: string; pages?: string[] }

function parseMeta(text: string): Meta {
  const value: unknown = JSON.parse(text)
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Expected a navigation object.")
  const { title, pages } = value as Record<string, unknown>
  if (title !== undefined && typeof title !== "string")
    throw new Error("Expected title to be a string.")
  if (
    pages !== undefined &&
    (!Array.isArray(pages) || pages.some((page) => typeof page !== "string"))
  )
    throw new Error("Expected pages to be an array of strings.")
  return { title, pages }
}

/**
 * Compile a Fumadocs content folder into a Docs SDK migration plan: pages with stable IDs and routes in Fumadocs
 * navigation order, a redirect for every URL that changes, and a located diagnostic for everything that does not
 * carry over as-is. It writes nothing.
 */
type MigrationOptions = {
  from?: string
  source?: string
  sourceBasePath?: string
  scope?: string
  target?: string
  i18n?: MigrationI18n
}

function checkI18n(i18n: unknown): MigrationI18n | undefined {
  if (i18n === undefined) return undefined
  const fail = (message: string, field = ""): never => {
    throw new DocsError("DOCS_OPERATION_INPUT", message, { field: `input.i18n${field}` })
  }
  if (typeof i18n !== "object" || i18n === null || Array.isArray(i18n))
    fail("Expected { languages, defaultLanguage }.")
  const { languages, defaultLanguage, parser, hideLocale, ...rest } = i18n as Record<
    string,
    unknown
  >
  if (Object.keys(rest).length) fail(`Unknown i18n field ${Object.keys(rest)[0]}.`)
  if (
    !Array.isArray(languages) ||
    !languages.length ||
    languages.some(
      (item) => typeof item !== "string" || !/^[a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*$/.test(item),
    ) ||
    new Set(languages).size !== languages.length
  )
    fail('Expected distinct language tags, such as ["en", "fr"].', ".languages")
  if (typeof defaultLanguage !== "string" || !(languages as string[]).includes(defaultLanguage))
    fail("defaultLanguage must be one of languages.", ".defaultLanguage")
  if (parser !== undefined && parser !== "dot" && parser !== "dir")
    fail('parser is "dot" or "dir".', ".parser")
  if (
    hideLocale !== undefined &&
    hideLocale !== "always" &&
    hideLocale !== "default-locale" &&
    hideLocale !== "never"
  )
    fail('hideLocale is "always", "default-locale" or "never".', ".hideLocale")
  return i18n as MigrationI18n
}

/**
 * The project settings that publish migrated languages where Fumadocs did: the locale leads the URL
 * (`/fr/docs/page/`), and the default language drops it when Fumadocs hid it.
 */
export function migrationConfig(i18n: MigrationI18n) {
  return {
    dimensions: ["locale"],
    editions: {
      defaultLocale: i18n.defaultLanguage,
      locales: [...i18n.languages],
      fallbackToDefaultLocale: true,
    },
    urls: {
      editions: "values" as const,
      ...((i18n.hideLocale ?? "never") !== "never" && { omitDefaults: true }),
    },
  }
}
type MigrationInput = { text?: string; revision: string }
const digest = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("hex")

type GitBookAsset = { path: string; data: string; pages: Set<string> }
async function inspectMigration(
  root: string,
  options: MigrationOptions,
  inputs: Map<string, MigrationInput>,
  assets: Map<string, string>,
  copies: Map<string, GitBookAsset>,
) {
  const format = migrationFrameworks.find((name) => name === (options.from ?? "fumadocs"))
  if (!format)
    throw new DocsError("DOCS_OPERATION_INPUT", "Unknown migration framework.", {
      field: "input.from",
    })
  const framework = format
  const rootConfig =
    framework === "mintlify" &&
    (await lstat(resolve(root, "docs.json")).then(
      (file) => file.isFile(),
      () => false,
    ))
  const readConfig = await captureConfig(root, inputs)
  const gitbook =
    framework === "gitbook" ? await gitbookSettings(readConfig, options.source) : undefined
  const source =
    gitbook?.root ?? options.source ?? (rootConfig ? "." : defaultContentDirectory[framework])
  const base = options.scope ?? "docs"
  const directory = resolve(root, source)
  const local = relative(
    await realpath(root),
    await realpath(directory).catch(() => {
      throw new DocsError("DOCS_SOURCE_MISSING", `No ${framework} content at ${source}.`, {
        source,
      })
    }),
  )
  if (
    (!local && framework === "fumadocs") ||
    local.startsWith("..") ||
    isAbsolute(local) ||
    isAbsolute(source) ||
    source.split("/").includes("..")
  )
    throw new DocsError("DOCS_OPERATION_INPUT", "The source must be inside the project.", {
      field: "input.source",
    })
  if (!base.split("/").every((part) => identifier.test(part)))
    throw new DocsError("DOCS_OPERATION_INPUT", `Invalid scope ${base}.`, { field: "input.scope" })
  const sourceBasePath =
    options.sourceBasePath?.replace(/\/$/, "") ??
    (framework === "fumadocs" ? `/${base}` : framework === "docusaurus" ? "/docs" : "")
  const i18n = checkI18n(options.i18n)
  if (i18n && framework !== "fumadocs")
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "The configured locale parser applies to Fumadocs only.",
      { field: "input.i18n" },
    )
  const config = i18n && migrationConfig(i18n)
  const languages = new Set(i18n?.languages)
  /** The language being walked and the folder its pages are relative to (its language folder with the dir parser). */
  let walking: { locale?: string; root: string } = { root: "" }
  const dot = i18n !== undefined && (i18n.parser ?? "dot") === "dot"
  const hide = i18n?.hideLocale ?? "never"
  /** A page's name without its extension and, with the dot parser, its language: guide.fr.mdx is guide. */
  const pageName = (file: string) => {
    const name = file.replace(/\.mdx?$/, "")
    const language = dot ? /\.([^.]+)$/.exec(name)?.[1] : undefined
    return language && languages.has(language) ? name.slice(0, -language.length - 1) : name
  }
  /** The file of a page in the language being walked: guide.fr.mdx, or guide.mdx for the default language. */
  const pageFile = (entries: readonly { name: string; isFile(): boolean }[], name: string) => {
    const files = entries
      .filter((entry) => entry.isFile() && /\.mdx?$/.test(entry.name))
      .map((entry) => entry.name)
    const named = (wanted: string) => files.find((file) => file.replace(/\.mdx?$/, "") === wanted)
    if (!dot) return named(name)
    return (
      named(`${name}.${walking.locale}`) ??
      (walking.locale === i18n!.defaultLanguage ? named(name) : undefined)
    )
  }
  /** Each page's URL without a language prefix, to resolve absolute links in its own language. */
  const unprefixed = new Map<MigratedPage, string>()
  if (
    (framework === "fumadocs" || sourceBasePath) &&
    (!/^\/[^?#\s\\]+$/.test(sourceBasePath) ||
      sourceBasePath
        .slice(1)
        .split("/")
        .some((part) => !part || part === "." || part === ".."))
  )
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Expected an absolute, non-root Fumadocs path such as /docs.",
      { field: "input.sourceBasePath" },
    )

  const diagnostics: MigrationDiagnostic[] = []
  const summary =
    gitbook &&
    (await gitbookSummary(
      source,
      gitbook.summary,
      readConfig,
      diagnostics,
      gitbook.requiresSummary,
    ))
  const gitbookFiles = new Set(summary?.entries.map((item) => item.file))
  if (gitbook) gitbookFiles.add(posix.join(source, gitbook.readme))
  const viteUrls =
    framework === "vitepress"
      ? await viteCleanUrls(source, await captureConfig(root, inputs), diagnostics)
      : true
  const pages: MigratedPage[] = []
  const parsedBodies = new Map<string, string>()
  const project = (path: string) => posix.join(source, path)

  async function readInput(path: string) {
    const bytes = await readFile(resolve(directory, path))
    const source = project(path)
    const text = isUtf8(bytes) ? bytes.toString("utf8") : undefined
    inputs.set(source, { text, revision: digest(bytes) })
    if (text === undefined)
      diagnostics.push({
        code: "MIGRATE_ENCODING",
        severity: "error",
        source,
        message: "Expected a UTF-8 migration source file.",
      })
    return text
  }

  const visitedPages = new Set<string>()
  const unparsedPages = new Set<string>()
  async function directoryEntries(path: string) {
    const entries = await readdir(resolve(directory, path), { withFileTypes: true })
    const names = new Map<string, "page" | "folder">()
    for (const entry of entries) {
      const pathInProject = project(posix.join(path, entry.name))
      if (
        framework !== "fumadocs" &&
        (entry.name.startsWith(".") ||
          ignoredInput(entry.name) ||
          pathInProject === "content/pages/" + base ||
          ((framework === "nextra" || framework === "docusaurus") && entry.name.startsWith("_")))
      )
        continue
      if (gitbook && !summary?.inferred && entry.isFile() && !gitbookFiles.has(pathInProject))
        continue
      if (
        gitbook &&
        !summary?.inferred &&
        entry.isDirectory() &&
        ![...gitbookFiles].some((item) => item?.startsWith(pathInProject + "/"))
      )
        continue
      if (!entry.isFile() && !entry.isDirectory())
        throw new DocsError(
          "DOCS_MIGRATION_SOURCE",
          "Expected a regular migration source file or folder.",
          { source: project(posix.join(path, entry.name)) },
        )
      if (entry.isDirectory()) names.set(entry.name, "folder")
      else if (/\.mdx?$/.test(entry.name)) names.set(pageName(entry.name), "page")
    }
    return { entries, names }
  }

  type Directory = Awaited<ReturnType<typeof directoryEntries>>
  const directories = new Map<string, Directory>()
  async function contents(path: string) {
    let directory = directories.get(path)
    if (!directory) {
      directory = await directoryEntries(path)
      directories.set(path, directory)
    }
    return directory
  }

  async function hasItem(path: string, item: string): Promise<boolean> {
    const { names } = await contents(path)
    const slash = item.indexOf("/")
    if (slash < 0) return names.has(item)
    const first = item.slice(0, slash)
    return names.get(first) === "folder" && hasItem(posix.join(path, first), item.slice(slash + 1))
  }

  async function folder(path: string, group: string) {
    const { entries, names } = await contents(path)
    let meta: Meta = {}
    // With the dot parser, meta.fr.json replaces meta.json for French.
    const localized = dot && entries.some((entry) => entry.name === `meta.${walking.locale}.json`)
    const metaFile = posix.join(path, localized ? `meta.${walking.locale}.json` : "meta.json")
    if (
      framework === "fumadocs" &&
      entries.some((entry) => entry.name === posix.basename(metaFile))
    ) {
      try {
        const text = await readInput(metaFile)
        if (text !== undefined) meta = parseMeta(text)
      } catch (error) {
        diagnostics.push({
          code: "MIGRATE_META",
          severity: "error",
          source: project(metaFile),
          message: `Cannot read Fumadocs navigation: ${(error as Error).message}`,
        })
      }
    }
    // Fumadocs orders by meta.json `pages`; "...rest" places the unlisted items, alphabetically.
    const order: { name: string; group: string }[] = []
    const listed = new Set<string>()
    let current = meta.title && path !== walking.root ? meta.title : group
    const rest = () =>
      [...names.keys()]
        .filter((name) => !listed.has(name))
        .sort()
        .map((name) => ({ name, group: current }))
    for (const item of meta.pages ?? ["...rest"]) {
      const separator = /^---(.*)---$/.exec(item)
      if (separator) {
        current = separator[1]!.trim() || current
        continue
      }
      if (item === "...rest") {
        const remaining = rest()
        remaining.forEach((entry) => listed.add(entry.name))
        order.push(...remaining)
        continue
      }
      if (item.startsWith("!")) {
        listed.add(item.slice(1))
        continue
      }
      if (/^\[.*\]\(.*\)$/.test(item)) {
        diagnostics.push({
          code: "MIGRATE_META_LINK",
          severity: "warning",
          source: project(metaFile),
          message: `Navigation link ${item} has no Docs SDK equivalent yet and was not carried over.`,
        })
        continue
      }
      if (!(await hasItem(path, item))) {
        diagnostics.push({
          code: "MIGRATE_META_UNKNOWN",
          severity: "warning",
          source: project(metaFile),
          message: `meta.json lists ${item}, which does not exist.`,
        })
        continue
      }
      listed.add(item)
      order.push({ name: item, group: current })
    }
    for (const name of names.keys())
      if (!listed.has(name) && !order.some((entry) => entry.name.startsWith(name + "/")))
        diagnostics.push({
          code: "MIGRATE_UNLISTED",
          severity: "info",
          source: project(
            posix.join(
              path,
              names.get(name) === "folder"
                ? name
                : entries.find(
                    (entry) =>
                      entry.isFile() && /\.mdx?$/.test(entry.name) && pageName(entry.name) === name,
                  )!.name,
            ),
          ),
          message: `${name} is not in ${project(metaFile)}, so Fumadocs hides it from navigation; it is not migrated.`,
        })

    for (const { name: item, group: section } of order) {
      const relativeItem = posix.join(path, item)
      const parent = posix.dirname(relativeItem)
      const pagePath = parent === "." ? "" : parent
      const name = posix.basename(item)
      const siblings = await contents(pagePath)
      if (siblings.names.get(name) === "folder") {
        await folder(relativeItem, section)
        continue
      }
      const file = pageFile(siblings.entries, name)
      if (!file) {
        diagnostics.push({
          code: "MIGRATE_UNTRANSLATED",
          severity: "info",
          source: project(posix.join(pagePath, name)),
          message: `${name} has no ${walking.locale} translation. Fumadocs shows the ${i18n!.defaultLanguage} page; Docs SDK links its ${i18n!.defaultLanguage} edition.`,
        })
        continue
      }
      const relativeFile = posix.join(pagePath, file)
      if (visitedPages.has(relativeFile)) continue
      visitedPages.add(relativeFile)
      const sourceFile = project(relativeFile)
      const text = await readInput(relativeFile)
      if (text === undefined) unparsedPages.add(sourceFile)
      const sourceLines = (text ?? "").split("\n")
      const header = migrationHeader(sourceLines, sourceFile, diagnostics, framework)
      const bodyLine = header.end + 1
      if (framework !== "fumadocs") {
        const changes: MigrationDiagnostic[] = []
        if (gitbook) gitbookImages(sourceLines, header.end, sourceFile, diagnostics)
        frameworkFixes(framework, sourceFile, sourceLines, header.end, header.values, changes)
        diagnostics.push(...changes)
        for (const { code, fix } of changes)
          if (fix && (code === "MIGRATE_ANCHOR" || gitbook)) sourceLines[fix.line - 1] = fix.to
        if (gitbook && text !== undefined) inputs.get(sourceFile)!.text = sourceLines.join("\n")
      }
      const heading = sourceLines
        .slice(header.end)
        .find((line) => line.trim())
        ?.match(/^#\s+(.+?)\s*#*\s*$/)?.[1]
        ?.replace(/`/g, "")
      const authoredTitle =
        typeof header.values.title === "string" ? header.values.title.trim() : undefined
      const title = authoredTitle || heading || name
      const description =
        typeof header.values.description === "string" ? header.values.description : undefined
      if (text !== undefined && !authoredTitle && !heading)
        diagnostics.push({
          code: "MIGRATE_TITLE",
          severity: "warning",
          source: sourceFile,
          line: 1,
          message: `No title or leading heading; using ${JSON.stringify(name)}.`,
        })
      // With the dir parser, the language folder is not part of the scope or the URL path.
      const localPath = walking.root ? pagePath.slice(walking.root.length + 1) : pagePath
      const scope = [base, ...localPath.split("/").filter(Boolean).map(slug)].join("/")
      const id = slug(name)
      if (id !== name)
        diagnostics.push({
          code: "MIGRATE_RENAMED",
          severity: "info",
          source: sourceFile,
          message: `${name} becomes the ID ${id}, since Docs SDK IDs are lowercase letters, digits, dots and dashes.`,
        })
      const urlPath =
        gitbook && sourceFile === project(gitbook.readme)
          ? sourceBasePath || "/"
          : framework !== "fumadocs"
            ? sourceUrl(framework, sourceBasePath, localPath, name, header.values)
            : [
                sourceBasePath,
                ...localPath.split("/").filter(Boolean),
                ...(name === "index" ? [] : [name]),
              ].join("/")
      const prefixed =
        walking.locale !== undefined &&
        hide !== "always" &&
        !(hide === "default-locale" && walking.locale === i18n!.defaultLanguage)
      if (framework !== "fumadocs" && urlPath === "/")
        diagnostics.push({
          code: "MIGRATE_ROOT_PLACEMENT",
          severity: gitbook ? "warning" : "error",
          source: sourceFile,
          line: 1,
          message: "Choose the Site home placement to preserve the upstream root URL.",
        })
      const oldUrl = prefixed
        ? `/${walking.locale}${urlPath}`
        : !viteUrls && name !== "index"
          ? urlPath + ".html"
          : urlPath
      let body = sourceLines.slice(bodyLine - 1).join("\n")
      if (framework !== "fumadocs") parsedBodies.set(sourceFile, body)
      let constructs: MdxConstruct[] = []
      if (
        text !== undefined &&
        (file.endsWith(".mdx") ||
          framework === "docusaurus" ||
          framework === "nextra" ||
          framework === "mintlify")
      ) {
        try {
          constructs = inspectMdx(body, {
            lineOffset: bodyLine - 1,
            sourceRanges: framework === "starlight" || framework === "mintlify",
          })
          if (framework === "starlight" || framework === "mintlify") {
            const normalized =
              framework === "starlight"
                ? starlightComponents(body, constructs, bodyLine - 1, sourceFile, diagnostics)
                : mintlifyComponents(body, constructs, sourceFile, diagnostics)
            if (normalized !== body) {
              body = normalized
              parsedBodies.set(sourceFile, body)
              const input = inputs.get(sourceFile)!
              input.text = [...sourceLines.slice(0, bodyLine - 1), body].join("\n")
              constructs = inspectMdx(body, { lineOffset: bodyLine - 1 })
            }
          }
        } catch (error) {
          if (!(error instanceof Error) || !("ruleId" in error) || typeof error.ruleId !== "string")
            throw error
          unparsedPages.add(sourceFile)
          diagnostics.push({
            code: "MIGRATE_MDX_SYNTAX",
            severity: "error",
            source: sourceFile,
            ...("line" in error &&
              typeof error.line === "number" && { line: error.line + bodyLine - 1 }),
            message: error.message,
          })
        }
      }
      if (framework !== "fumadocs" && !file.endsWith(".mdx"))
        for (const construct of constructs) {
          if (construct.kind === "jsx" && construct.supported)
            diagnostics.push({
              code: "MIGRATE_MDX_EXTENSION",
              severity: "error",
              source: sourceFile,
              line: construct.line,
              message:
                "This Markdown document uses JSX. Select an MDX output to keep the component projection.",
            })
        }
      const bodyLines = body.split("\n")
      for (const construct of constructs.filter(
        (item) => !item.supported && item.kind === "esm" && item.line,
      )) {
        // Imports of Fumadocs UI components that Docs SDK provides built in can simply be removed. Adjacent import lines
        // parse as one block, so every line of it must be such an import, and each is removed.
        const lines = bodyLines
          .slice(construct.line! - bodyLine, (construct.endLine ?? construct.line!) - bodyLine + 1)
          .map((text, index) => ({ text, line: construct.line! + index }))
          .filter((item) => item.text.trim())
        const imports = lines.map((item) => ({
          ...item,
          names:
            /^import\s*\{([\w\s,]+)\}\s*from\s*["']fumadocs-ui\/components(?:\/[\w/-]+)?["'];?\s*$/
              .exec(item.text)?.[1]
              ?.split(",")
              .map((name) => name.trim())
              .filter(Boolean),
        }))
        if (
          imports.length &&
          imports.every(
            (item) =>
              item.names?.length &&
              item.names.every((name) => (semanticComponents as readonly string[]).includes(name)),
          )
        ) {
          construct.supported = true
          for (const item of imports)
            diagnostics.push({
              code: "MIGRATE_IMPORT_REMOVED",
              severity: "info",
              source: sourceFile,
              line: item.line,
              message: `${item.names!.join(", ")} ${item.names!.length === 1 ? "is" : "are"} built into Docs SDK; the import is removed.`,
              fix: { line: item.line, from: item.text, to: "" },
            })
        }
      }
      for (const construct of constructs.filter((item) => !item.supported))
        diagnostics.push({
          code: "MIGRATE_MDX",
          severity: "error",
          source: sourceFile,
          line: construct.line,
          message:
            construct.kind === "jsx"
              ? `<${construct.name}> has no Docs SDK projection. Rewrite it as Markdown or register a semantic component.`
              : `${construct.kind === "esm" ? "Import or export" : "Expression"} ${JSON.stringify(construct.name)} cannot run in Docs SDK content. Remove it.`,
        })
      const route = editionRoute(
        { scope, id, dimensions: walking.locale ? { locale: walking.locale } : {} },
        id,
        config && {
          order: config.dimensions,
          editions: "values",
          ...(config.urls.omitDefaults && { omit: { locale: i18n!.defaultLanguage } }),
        },
      )
      const migrated: MigratedPage = {
        scope,
        id,
        title,
        ...(description ? { description } : {}),
        file: sourceFile,
        bodyLine,
        oldUrl,
        route,
        group: section,
        constructs,
        ...(walking.locale !== undefined && { locale: walking.locale }),
      }
      unprefixed.set(migrated, urlPath)
      pages.push(migrated)
    }
  }
  if (!i18n) await folder("", "Docs")
  else
    for (const locale of [
      i18n.defaultLanguage,
      ...i18n.languages.filter((language) => language !== i18n.defaultLanguage),
    ]) {
      // The default language first, so it keeps a URL that every language shares when Fumadocs hides the prefix.
      walking = { locale, root: dot ? "" : locale }
      if (!dot && (await contents("")).names.get(locale) !== "folder") {
        diagnostics.push({
          code: "MIGRATE_I18N_FOLDER",
          severity: "warning",
          source: project(locale),
          message: `No ${locale} folder; the dir parser keeps each language in its own folder.`,
        })
        continue
      }
      await folder(walking.root, "Docs")
    }

  // Only public files named by these pages participate in the reviewed migration.
  const baseDirectory = await realpath(root)
  async function existingAsset(pathname: string) {
    if (!pathname || /%(2f|5c)/i.test(pathname)) return false
    let path: string
    try {
      path = "public" + decodeURIComponent(pathname)
    } catch {
      return false
    }
    if (
      path.includes("\\") ||
      path.includes("\0") ||
      path.split("/").some((part) => !part || ignoredInput(part))
    )
      return false
    if (assets.has(path)) return true
    const absolute = resolve(baseDirectory, path)
    const resolved = await realpath(absolute).catch((error) => {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return undefined
      throw error
    })
    if (resolved !== absolute || !(await lstat(absolute)).isFile()) return false
    assets.set(path, digest(await readFile(absolute)))
    return true
  }

  // Fumadocs links omit extensions and may be relative to the page URL; Docs SDK links name the source file.
  const byUrl = new Map<string, MigratedPage>()
  for (const page of pages) if (!byUrl.has(page.oldUrl)) byUrl.set(page.oldUrl, page)
  const byPath = new Map(
    pages.map((page) => [`${page.locale ?? ""}\0${unprefixed.get(page)}`, page]),
  )
  // An absolute link without a language opens the page in the linking page's language, else in the default one.
  const lookup = (page: MigratedPage, url: string) =>
    byPath.get(`${page.locale ?? ""}\0${url}`) ??
    (i18n ? byPath.get(`${i18n.defaultLanguage}\0${url}`) : undefined) ??
    byUrl.get(url)
  for (const page of pages) {
    if (unparsedPages.has(page.file)) continue
    const original = inputs.get(page.file)!.text!
    const body =
      parsedBodies.get(page.file) ??
      original
        .split("\n")
        .slice(page.bodyLine - 1)
        .join("\n")
    const offset = original.length - body.length
    for (const { url, line, image, media, pathRange: range } of markdownLinks(body, {
      sourceRanges: true,
      mdx: page.file.endsWith(".mdx"),
      lineOffset: page.bodyLine - 1,
    })) {
      const index = (line ?? page.bodyLine) - 1
      if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(url)) continue
      if (gitbook) {
        const asset = await gitbookAsset(root, source, page.file, url)
        if (asset && range) {
          const revision = digest(asset.bytes)
          const ext = posix.extname(asset.file).toLowerCase()
          if (!/^\.(?:png|jpe?g|gif|webp|avif|svg|pdf|mp[34]|webm|wav|zip)$/.test(ext)) {
            diagnostics.push({
              code: "MIGRATE_ASSET",
              severity: "error",
              source: page.file,
              line: index + 1,
              message: "Review the attachment type " + ext + " before publishing.",
            })
            continue
          }
          const key = "gitbook-assets/" + base + "/" + revision + ext
          let copy = copies.get(key)
          if (!copy) {
            copy = { path: key, data: asset.bytes.toString("base64"), pages: new Set() }
            copies.set(key, copy)
          }
          copy.pages.add(page.file)
          assets.set(asset.file, revision)
          diagnostics.push({
            code: "MIGRATE_ASSET_LINK",
            severity: "info",
            source: page.file,
            line: index + 1,
            message: "Publish the captured Git Sync attachment from " + asset.file + ".",
            fix: {
              line: index + 1,
              from: url,
              to: "/" + key,
              range: { start: offset + range.start, end: offset + range.end },
            },
          })
          continue
        }
      }
      const assetUrl = URL.parse(url, "https://docs.invalid" + page.oldUrl)
      if (
        assetUrl?.origin === "https://docs.invalid" &&
        !url.startsWith("?") &&
        (await existingAsset(assetUrl.pathname))
      ) {
        if (!url.startsWith("/")) {
          if (!range)
            diagnostics.push({
              code: "MIGRATE_LINK_RANGE",
              severity: "error",
              source: page.file,
              line: index + 1,
              message: `Cannot locate the destination of asset ${url} in its source.`,
            })
          else
            diagnostics.push({
              code: "MIGRATE_ASSET_LINK",
              severity: "info",
              source: page.file,
              line: index + 1,
              message: `Keep the public asset at ${assetUrl.pathname} when the page moves.`,
              fix: {
                line: index + 1,
                from: url,
                to: assetUrl.pathname,
                range: { start: offset + range.start, end: offset + range.end },
              },
            })
        }
        continue
      }
      if (media) {
        diagnostics.push({
          code: "MIGRATE_ASSET",
          severity: framework === "fumadocs" ? "warning" : "error",
          source: page.file,
          line: index + 1,
          message: `Copy the media file ${url} into the project's public folder before publishing.`,
        })
        continue
      }
      if (image) {
        // Fumadocs serves images from the Next.js app's public/ folder; Docs SDK serves them from this project's public/.
        const [path] = url.split(/[?#]/) as [string]
        diagnostics.push(
          path.startsWith("/")
            ? {
                code: "MIGRATE_ASSET",
                severity: framework === "fumadocs" ? "warning" : "error",
                source: page.file,
                line: index + 1,
                message: `Image ${path} comes from the Fumadocs app's public/ folder. Copy it to public${path} here, or the build reports a broken image.`,
              }
            : {
                code: "MIGRATE_ASSET_RELATIVE",
                severity: "error",
                source: page.file,
                line: index + 1,
                message: `Image ${url} is relative to the page. Move it into public/ and link it by its site path, such as /images/${posix.basename(path)}.`,
              },
        )
        continue
      }
      const [path, suffix] = /^([^?#]*)(.*)$/.exec(url)!.slice(1) as [string, string]
      const target = !path
        ? page.oldUrl
        : path.startsWith("/")
          ? path.replace(/\/$/, "")
          : posix
              .normalize(posix.join(page.oldUrl, page.oldUrl.endsWith("/") ? "" : "..", path))
              .replace(/\/$/, "")
      const literalFile = posix.normalize(posix.join(posix.dirname(page.file), path))
      const found =
        (framework !== "fumadocs" && !path.startsWith("/")
          ? pages.find((candidate) => candidate.file === literalFile)
          : undefined) ??
        lookup(page, target) ??
        lookup(page, target.replace(/\/index$/, ""))
      const to = found && posix.relative(posix.dirname(page.file), found.file) + suffix
      if (found && !range) {
        diagnostics.push({
          code: "MIGRATE_LINK_RANGE",
          severity: "error",
          source: page.file,
          line: index + 1,
          message: `Cannot locate the destination of link ${url} in its source.`,
        })
        continue
      }
      diagnostics.push(
        found && to && range
          ? {
              code: "MIGRATE_LINK",
              severity: "warning",
              source: page.file,
              line: index + 1,
              message: `Link ${url} should point to the source file: ${to}.`,
              fix: {
                line: index + 1,
                from: url,
                to,
                range: { start: offset + range.start, end: offset + range.end },
              },
            }
          : {
              code: "MIGRATE_LINK_UNKNOWN",
              severity: "error",
              source: page.file,
              line: index + 1,
              message: `Link ${url} matches no migrated page.`,
            },
      )
    }
  }

  const ids = new Map<string, string>()
  for (const page of pages) {
    const key = `${page.scope}/${page.id}${page.locale ? `@locale=${page.locale}` : ""}`
    if (ids.has(key))
      diagnostics.push({
        code: "MIGRATE_DUPLICATE",
        severity: "error",
        source: page.file,
        message: `${page.file} and ${ids.get(key)} both become ${key}.`,
      })
    else ids.set(key, page.file)
  }
  const order = { error: 0, warning: 1, info: 2 }
  return {
    from: framework,
    source,
    ...(sourceBasePath !== `/${base}` && { sourceBasePath: sourceBasePath || "/" }),
    ...(config && { config }),
    pages,
    // A shared meta.json is read once per language; report each finding once.
    diagnostics: [
      ...new Map(diagnostics.map((item) => [JSON.stringify(item), item])).values(),
    ].sort(
      (left, right) =>
        order[left.severity] - order[right.severity] ||
        (left.source < right.source
          ? -1
          : left.source > right.source
            ? 1
            : (left.line ?? 0) - (right.line ?? 0)),
    ),
  }
}

async function captureConfig(root: string, inputs: Map<string, MigrationInput>) {
  const rootDirectory = await realpath(root)
  const readConfig = async (file: string) => {
    if (inputs.has(file)) return inputs.get(file)!.text
    const absolute = resolve(rootDirectory, file)
    const resolved = await realpath(absolute).catch((error) => {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error
    })
    if (!resolved) return undefined
    if (
      resolved !== absolute ||
      !resolved.startsWith(rootDirectory + "/") ||
      !(await lstat(resolved)).isFile()
    )
      throw new DocsError(
        "DOCS_MIGRATION_SOURCE",
        "Expected a regular project configuration file.",
        { source: file },
      )
    const bytes = await readFile(resolved)
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    inputs.set(file, { text, revision: digest(bytes) })
    return text
  }
  return readConfig
}

/** Compute the reviewed output bytes from the same input strings that supplied diagnostics and link fixes. */
async function prepareMigration(
  root: string,
  options: MigrationOptions & { expectedPlan?: string },
) {
  if (options.from === "lenso")
    return (await import("./lenso-migration.js")).prepareLensoMigration(root, options)
  const inputs = new Map<string, MigrationInput>()
  const assets = new Map<string, string>()
  const copies = new Map<string, GitBookAsset>()
  const inspection = await inspectMigration(root, options, inputs, assets, copies)
  const base = options.scope ?? "docs"
  const expected = `content/pages/${base}`
  const target = posix.normalize(options.target ?? expected).replace(/\/$/, "")
  if (target !== expected)
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      `Migrated pages are found by their folder, so write them to ${expected} (the scope's folder under content/pages).`,
      { field: "input.target" },
    )
  const { diagnostics, pages } = inspection
  const failing = new Set(
    diagnostics.filter((item) => item.severity === "error").map((item) => item.source),
  )
  const fixes = new Map<string, NonNullable<MigrationDiagnostic["fix"]>[]>()
  const dependents = new Map<string, string[]>()
  for (const { source, code, fix } of diagnostics) {
    if (!fix) continue
    const edits = fixes.get(source) ?? []
    edits.push(fix)
    fixes.set(source, edits)
    if (code === "MIGRATE_LINK") {
      const destination = posix.join(posix.dirname(source), fix.to.replace(/[?#].*$/, ""))
      const sources = dependents.get(destination) ?? []
      sources.push(source)
      dependents.set(destination, sources)
    }
  }
  const skipped = pages
    .filter((page) => failing.has(page.file))
    .map((page) => ({ file: page.file, reason: "has errors" }))
  for (const { file } of skipped) {
    for (const source of dependents.get(file) ?? []) {
      if (failing.has(source)) continue
      failing.add(source)
      skipped.push({ file: source, reason: `links to ${file}, which is not migrated` })
    }
  }
  const ready = pages.filter((page) => !failing.has(page.file))
  const readConfig = await captureConfig(root, inputs)
  const metadata = (page: MigratedPage) =>
    parsePageFrontmatter(inputs.get(page.file)!.text!.split("\n"), page.file).values
  const settings =
    inspection.from === "gitbook" && (await gitbookSettings(readConfig, options.source))
  const navigation = settings
    ? gitbookNavigation(
        await gitbookSummary(
          inspection.source,
          settings.summary,
          readConfig,
          [],
          settings.requiresSummary,
        ),
        ready,
        diagnostics,
      )
    : inspection.from !== "fumadocs" &&
      (await frameworkNavigation(
        inspection.from,
        ready,
        posix.normalize(inspection.source),
        readConfig,
        metadata,
        diagnostics,
      ))
  const aliases = settings
    ? settings.aliases.flatMap((alias) => {
        const page = ready.find((page) => page.file === posix.join(settings.root, alias.to))
        if (page)
          return [
            { from: posix.join("/", options.sourceBasePath ?? "", alias.from), to: page.route },
          ]
        diagnostics.push({
          code: "MIGRATE_REDIRECT_REVIEW",
          severity: "warning",
          source: posix.join(options.source ?? ".", ".gitbook.yaml"),
          message: "Unknown redirect target " + alias.to,
        })
        return []
      })
    : []
  const plan = {
    ...inspection,
    ...(navigation && { navigation }),
    summary: {
      pages: pages.length,
      ready: ready.length,
      needsWork: skipped.length,
      errors: diagnostics.filter((item) => item.severity === "error").length,
      warnings: diagnostics.filter((item) => item.severity === "warning").length,
    },
    redirects: [
      ...ready
        .filter((page) => !(settings && page.oldUrl === "/") && page.oldUrl + "/" !== page.route)
        .map((page) => ({ from: page.oldUrl, to: page.route })),
      ...aliases,
    ],
  }
  // When Fumadocs hides every language prefix, languages share a URL; it keeps redirecting to the default language.
  const redirected = new Set<string>()
  const redirects = plan.redirects
    .map((redirect) => ({
      from: redirect.from.endsWith("/") ? redirect.from : `${redirect.from}/`,
      to: redirect.to,
    }))
    .filter(
      (redirect) =>
        redirect.from !== redirect.to &&
        !redirected.has(redirect.from) &&
        redirected.add(redirect.from),
    )
  /** Where a page is written, relative to the target: its scope below the base, then its ID. */
  const local = (page: MigratedPage) =>
    posix.join(
      page.locale ? `@locale=${page.locale}` : "",
      page.scope.slice(base.length + 1),
      `${page.id}${posix.extname(page.file)}`,
    )
  const byFile = new Map(ready.map((page) => [page.file, page]))
  // A fixed link names the linked page's source file; aim it at where that page is written instead.
  const retarget = (page: MigratedPage, to: string) => {
    const path = to.split(/[?#]/, 1)[0]!
    if (path.startsWith("/")) return path
    const linkedPage = byFile.get(posix.normalize(posix.join(posix.dirname(page.file), path)))
    if (!linkedPage) return path
    const relativePath = posix.relative(posix.dirname(local(page)), local(linkedPage))
    return relativePath
  }
  const outputs = new Map<string, string>()
  const order = new Map<string, string[]>()
  const note = (folder: string, name: string) => {
    const names = order.get(folder) ?? []
    if (!names.includes(name)) names.push(name)
    order.set(folder, names)
  }
  for (const page of ready) {
    let source = inputs.get(page.file)!.text!
    const edits = fixes.get(page.file) ?? []
    for (const fix of edits
      .filter((fix) => fix.range)
      .sort((a, b) => b.range!.start - a.range!.start)) {
      const { start, end } = fix.range!
      source = source.slice(0, start) + retarget(page, fix.to) + source.slice(end)
    }
    const lines = source.split("\n")
    for (const fix of edits.filter((fix) => !fix.range && !settings))
      lines[fix.line - 1] = fix.to === "> " + fix.from ? "> " + lines[fix.line - 1] : fix.to
    // Keep authored YAML, including lists, quoted values, aliases and multiline descriptions.
    const head = lines.slice(0, page.bodyLine - 1)
    const header = parsePageFrontmatter(head, page.file)
    let outputHeader =
      typeof header.values.title === "string" && header.values.title.trim()
        ? head.join("\n")
        : header.withTitle(page.title)
    if (page.id === "index")
      outputHeader = outputHeader.replace(
        /^---\r?\n/,
        (opening) => opening + `route: /${page.scope}/index/` + opening.slice(3),
      )
    outputs.set(
      local(page),
      outputHeader +
        "\n" +
        lines
          .slice(page.bodyLine - 1)
          .join("\n")
          .replace(/^\s*\n/, ""),
    )
    // Keep the Fumadocs order: each folder lists its pages and subfolders as they first appear.
    const parts = local(page).split("/")
    for (let depth = 0; depth < parts.length; depth++)
      if (!parts[depth]!.startsWith("@"))
        note(parts.slice(0, depth).join("/"), depth === parts.length - 1 ? page.id : parts[depth]!)
  }
  for (const [folder, names] of order)
    outputs.set(posix.join(folder, "_meta.json"), JSON.stringify({ pages: names }, null, 2) + "\n")
  outputs.set(
    "redirects.ts",
    [
      `// Generated by docs migrate ${plan.from} from ${plan.source}. Spread migratedRedirects into the redirects array in`,
      "// the project configuration to preserve the original URLs.",
      "export const migratedRedirects = [",
      ...redirects.map((redirect) => `  ${JSON.stringify(redirect).replace(/":/g, '": ')},`),
      "]",
      ...(navigation
        ? [
            "",
            "export const migratedNavigation = " +
              JSON.stringify(navigation, null, 2) +
              " as const",
          ]
        : []),
      ...(plan.config
        ? [
            "",
            "// Fumadocs i18n puts the language first. Use these settings in the project configuration to keep those URLs.",
            `export const migratedDimensions = ${JSON.stringify(plan.config.dimensions)}`,
            `export const migratedEditions = ${JSON.stringify(plan.config.editions)}`,
            `export const migratedUrls = ${JSON.stringify(plan.config.urls)}`,
          ]
        : []),
      "",
    ].join("\n"),
  )
  const attachments = [...copies.values()]
    .filter((copy) => [...copy.pages].some((file) => byFile.has(file)))
    .map(({ path, data }) => ({ path, data }))
  if (attachments.length) {
    const bundle = target + "/gitbook-assets.json"
    outputs.set("gitbook-assets.json", JSON.stringify(attachments) + "\n")
    outputs.set(
      "redirects.ts",
      outputs.get("redirects.ts")! +
        '\nimport { defineSource } from "@docs-sdk-dev/core/sources"\n' +
        "export const migratedAssets = defineSource({sourceId:" +
        JSON.stringify("gitbook-assets/" + base) +
        ',implementationRevision:"1",inputs:[' +
        JSON.stringify(bundle) +
        "],async load({read}) {\n" +
        "  const files: {path:string;data:string}[] = JSON.parse((await read(" +
        JSON.stringify(bundle) +
        ")).text)\n" +
        '  return {assets:files.map(file=>({path:file.path,bytes:Buffer.from(file.data,"base64")}))}\n}})\n',
    )
  }
  const files = [...outputs].map(([path, text]) => ({
    path,
    bytes: Buffer.byteLength(text),
    sha256: digest(text),
  }))
  const inputRevisions = Object.fromEntries(
    [...inputs].map(([path, input]) => [path, input.revision]),
  )
  const planRevision = digest(
    canonicalJson({
      schemaVersion: 1,
      target,
      inputs: inputRevisions,
      ...(assets.size && { assets: Object.fromEntries(assets) }),
      files,
      plan,
    }),
  )
  if (options.expectedPlan !== undefined && options.expectedPlan !== planRevision)
    throw new DocsError(
      "DOCS_PLAN_STALE",
      "Migration inputs or candidate output changed. Review a fresh migration plan.",
    )
  const result = {
    target,
    planRevision,
    ...(plan.sourceBasePath !== undefined && { sourceBasePath: plan.sourceBasePath }),
    written: files.map((file) => posix.join(target, file.path)),
    skipped,
    next:
      `Import migratedRedirects from "./${target}/redirects.ts" in docs.config.ts and spread it into redirects. ` +
      (attachments.length
        ? "Register migratedAssets in sources to serve the captured GitBook attachments. "
        : "") +
      (navigation ? "Use migratedNavigation in site.navigation.views.sidebar. " : "") +
      (plan.config
        ? "Set dimensions, editions and urls to migratedDimensions, migratedEditions and migratedUrls from the same file. "
        : "") +
      `Run docs build to publish the pages and redirects.`,
    redirects,
  }
  return { plan, outputs, files, result }
}

export async function migrateDocumentation(
  root: string,
  options: MigrationOptions & { includeContent?: boolean } = {},
) {
  const { plan, outputs, files, result } = await prepareMigration(root, options)
  return {
    ...plan,
    target: result.target,
    planRevision: result.planRevision,
    skipped: result.skipped,
    files: files.map((file) => ({
      ...file,
      ...(options.includeContent && { text: outputs.get(file.path)! }),
    })),
  }
}

export type MigrationSection = "pages" | "diagnostics" | "redirects" | "skipped" | "files"

export async function migrationPage(
  root: string,
  options: MigrationOptions & {
    section: MigrationSection
    offset?: number
    limit?: number
    expectedPlan?: string
  },
) {
  const { section, offset = 0, limit = 25 } = options
  const {
    plan,
    files,
    result: { target, planRevision, skipped },
  } = await prepareMigration(root, options)
  const rows = {
    pages: plan.pages,
    diagnostics: plan.diagnostics,
    redirects: plan.redirects,
    skipped,
    files,
  }[section]
  if (offset && offset >= rows.length)
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Offset is outside this section of the migration plan.",
      { field: "input.offset" },
    )
  const end = offset + limit
  return {
    planRevision,
    target,
    ...(plan.sourceBasePath !== undefined && { sourceBasePath: plan.sourceBasePath }),
    summary: plan.summary,
    section,
    total: rows.length,
    items: rows.slice(offset, end),
    ...(end < rows.length && { nextOffset: end }),
  }
}

export async function migrationFile(
  root: string,
  options: MigrationOptions & {
    path: string
    expectedPlan: string
    cursor?: string
    maxBytes?: number
  },
) {
  const { path, cursor, maxBytes = 8192 } = options
  const {
    outputs,
    files,
    result: { target, planRevision },
  } = await prepareMigration(root, options)
  const scope = digest(canonicalJson([planRevision, path]))
  const invalid = () =>
    new DocsError(
      "DOCS_MIGRATION_CURSOR",
      "Invalid migration file cursor. Restart the file read.",
      { field: "input.cursor" },
    )
  const offset = chunkOffset(cursor, scope, invalid)
  const file = files.find((file) => file.path === path)
  if (!file)
    throw new DocsError(
      "DOCS_MIGRATION_FILE",
      "No candidate file at this path in the migration plan.",
      { field: "input.path" },
    )
  const bytes = Buffer.from(outputs.get(path)!)
  if (offset && (offset >= bytes.length || (bytes[offset]! & 0xc0) === 0x80)) throw invalid()
  const remaining = bytes.subarray(offset)
  const end = utf8ChunkEnd(remaining, maxBytes)
  return {
    target,
    planRevision,
    file,
    text: remaining.toString("utf8", 0, end),
    ...(end < remaining.length && { nextCursor: scope + ":" + (offset + end) }),
  }
}

async function matchesOutput(
  directory: string,
  outputs: Map<string, string>,
  prefix = "",
): Promise<boolean> {
  const entries = await readdir(directory, { withFileTypes: true })
  const expected = new Set(
    [...outputs.keys()]
      .filter((path) => path.startsWith(prefix))
      .map((path) => path.slice(prefix.length).split("/")[0]),
  )
  if (entries.length !== expected.size) return false
  for (const entry of entries) {
    if (!expected.has(entry.name)) return false
    const key = prefix + entry.name
    const file = resolve(directory, entry.name)
    if (entry.isDirectory() && !outputs.has(key)) {
      if (!(await matchesOutput(file, outputs, key + "/"))) return false
    } else if (
      !entry.isFile() ||
      !outputs.has(key) ||
      !(await readFile(file)).equals(Buffer.from(outputs.get(key)!))
    )
      return false
  }
  return true
}

export async function applyMigration(
  root: string,
  options: MigrationOptions & { expectedPlan?: string; revert?: boolean },
) {
  if (options.revert && !options.expectedPlan)
    throw new DocsError(
      "DOCS_OPERATION_INPUT",
      "Reverting a migration requires its reviewed plan revision.",
    )
  const { outputs, result } = await prepareMigration(root, options)
  const base = await realpath(root)
  const absolute = resolve(base, result.target)
  // Check each existing ancestor before creating a missing descendant.
  let directory = base
  for (const part of posix.dirname(result.target).split("/")) {
    directory = resolve(directory, part)
    await mkdir(directory).catch((error) => {
      if (error.code !== "EEXIST") throw error
    })
    if (!(await lstat(directory)).isDirectory())
      throw new DocsError("DOCS_WRITE_CONFLICT", "Migration needs a regular target directory.", {
        source: directory,
      })
  }
  const state = resolve(base, ".docs-sdk")
  await mkdir(state, { recursive: true })
  const lock = resolve(state, "migrate-" + digest(result.target) + ".lock")
  await mkdir(lock).catch((error) => {
    if (error.code === "EEXIST")
      throw new DocsError("DOCS_WRITE_CONFLICT", "Another writer holds the migration target lock.")
    throw error
  })
  try {
    const existing = await lstat(absolute).catch((error) => {
      if (error.code !== "ENOENT") throw error
    })
    if (options.revert) {
      let backup = resolve(state, "reverted-migration-" + result.planRevision)
      if (!existing && (await lstat(backup).catch(() => undefined)))
        return {
          ...result,
          status: "reverted" as const,
          written: [],
          next: "Reviewed output saved in " + relative(base, backup),
        }
      if (!existing?.isDirectory() || !(await matchesOutput(absolute, outputs)))
        throw new DocsError(
          "DOCS_WRITE_CONFLICT",
          "Migrated output changed. Preserve local edits before reverting.",
          { source: result.target },
        )
      if (await lstat(backup).catch(() => undefined))
        backup = resolve(await mkdtemp(backup + "-"), "output")
      await rename(absolute, backup)
      return {
        ...result,
        status: "reverted" as const,
        written: [],
        next:
          "Reviewed output saved in " +
          relative(base, backup) +
          ". Remove its imports from your project configuration.",
      }
    }
    if (existing) {
      if (
        options.expectedPlan &&
        existing.isDirectory() &&
        (await matchesOutput(absolute, outputs))
      )
        return { status: "already-current" as const, ...result }
      throw new DocsError(
        "DOCS_WRITE_CONFLICT",
        `${result.target} already exists; migration writes only into a new folder.`,
        { source: result.target },
      )
    }
    const stage = await mkdtemp(resolve(state, "migrate-"))
    try {
      for (const [path, text] of outputs) {
        const file = resolve(stage, path)
        await mkdir(dirname(file), { recursive: true })
        await writeFile(file, text)
      }
      await rename(stage, absolute)
    } finally {
      await rm(stage, { recursive: true, force: true })
    }
  } finally {
    await rm(lock, { recursive: true, force: true })
  }
  return { status: "applied" as const, ...result }
}

export { migrateDocumentation as migrateFumadocs, applyMigration as applyFumadocs }

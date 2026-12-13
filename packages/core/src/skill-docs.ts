import { parse as parseYaml } from "yaml"
import { defineCollection } from "./authoring.js"
import { defineExtension, type Extension } from "./extensions.js"
import { markdownParser } from "./markdown-parser.js"
import { nav } from "./navigation-builder.js"
import { DocsError, type Provenance, type Template } from "./model.js"
import { pageTitleHeading } from "./page-source.js"
import { defineSource, type SourceAdapterContext, type SourceAsset } from "./source.js"
import { inlineCode, type PageInput, type TemplateDefinition } from "./template.js"

/** One place to discover Agent Skills. A local entry reads the project capture; a Git entry reads a pinned `docs.sources.json` mount. */
export interface SkillDocsSource {
  /** Globs of `SKILL.md` files relative to the project root, or to the Git mount. */
  include?: string | readonly string[]
  /** Globs of `SKILL.md` files to leave out, relative to the same root as `include`. */
  exclude?: string | readonly string[]
  /** A Git source declared in `docs.sources.json` with `providerInputs`. Sync it with `docs sources sync NAME`. */
  git?: string
  /** Heading for this group in the catalog and sidebar. */
  label?: string
  /** Route segment that keeps Skills with the same name apart, such as `acme` in `/skills/acme/pdf/`. */
  namespace?: string
  /** Repository readers install from, such as `owner/repo` or an HTTPS URL. A Git entry defaults to its declared repository. */
  repository?: string
  /** License to show when an upstream Skill declares none. Set it only after confirming you may republish the content. */
  license?: string
}

export interface SkillDocsOptions {
  /** Route scope and Collection ID. Defaults to `skills`. */
  scope?: string
  /** Catalog page title. Defaults to `Skills`. */
  title?: string
  /** Catalog introduction, shown as plain text. */
  description?: string
  /** Defaults to every `SKILL.md` in the project capture outside `public/`, `content/sources/` and dependencies. */
  sources?: readonly SkillDocsSource[]
  /** Directories inside a Skill whose Markdown files become child documents. Defaults to `references` and `reference`. */
  referenceDirectories?: readonly string[]
  /** Return the install command for a Skill, or `false` to omit the install section. */
  install?: false | ((skill: SkillInstallInput) => string | undefined)
  /** Template for Skill and reference pages. Extend `skillTemplate()` or supply a complete replacement. */
  template?: Template<SkillPageData>
  /** Template for the catalog page. Extend `skillCatalogTemplate()` or supply a complete replacement. */
  catalogTemplate?: Template<SkillCatalogData>
  /** Repository for install commands and source links of local Skills, such as `owner/repo`. */
  repository?: string
  /** Navigation view for the sidebar of every generated page, or `false` to leave navigation to the project. Defaults to the scope. */
  navigation?: string | false
  /** Stable name when the extension is enabled more than once. */
  instance?: string
}

export interface SkillInstallInput {
  name: string
  repository?: string
  source: SkillSourceData
}

export interface SkillSourceData {
  kind: "local" | "git"
  /** The `docs.sources.json` name of a Git entry. */
  name?: string
  label?: string
  /** Repository web URL, when known. */
  repository?: string
  /** Path of the file in its repository, or in the project for a local Skill. */
  path: string
  /** Web URL of the file at the pinned commit, when the repository is on GitHub. */
  url?: string
  commit?: string
  /** SHA-256 of the file bytes. */
  revision: string
}

export interface SkillReferenceLink {
  title: string
  /** Original path inside the Skill directory, such as `references/forms.md`. */
  path: string
  /** Link target relative to the linking document's source file. */
  link: string
}

/** Template data for a Skill page or one of its reference documents. */
export interface SkillPageData {
  kind: "skill" | "reference"
  name: string
  title: string
  description: string
  license?: string
  compatibility?: string
  allowedTools?: readonly string[]
  metadata?: Readonly<Record<string, string>>
  /** Every field of the original frontmatter, for templates that show non-standard keys. */
  frontmatter: Readonly<Record<string, unknown>>
  source: SkillSourceData
  install?: string
  /** Site path of the original Markdown file. */
  raw: string
  licenseFile?: { path: string; url: string }
  references: readonly SkillReferenceLink[]
  /** For a reference document: its Skill page. */
  skill?: { title: string; link: string }
}

export interface SkillCatalogData {
  title: string
  description?: string
  groups: readonly {
    label?: string
    skills: readonly {
      name: string
      title: string
      description: string
      link: string
      references: number
    }[]
  }[]
}

const identifier = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/
const skillName = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const maxText = 1024 * 1024
const maxAsset = 8 * 1024 * 1024
const defaultExclude = [
  "public/**",
  "content/sources/**",
  "**/node_modules/**",
  "dist/**",
  "**/.*/**",
] as const
const license = /^(?:LICEN[CS]E|COPYING)(?:[.-][A-Za-z0-9]+)*$/i

const fail = (message: string, source: string, field?: string): never => {
  throw new DocsError("DOCS_SKILL_INVALID", message, { source, ...(field && { field }) })
}

const dirname = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")))
const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1)
function normalize(path: string) {
  const parts: string[] = []
  for (const part of path.split("/")) {
    if (!part || part === ".") continue
    if (part === "..") {
      if (!parts.length) return undefined
      parts.pop()
    } else parts.push(part)
  }
  return parts.join("/")
}
const join = (...parts: string[]) => normalize(parts.filter(Boolean).join("/"))
/** A relative link from one file's directory to another file. */
function relative(from: string, to: string) {
  const base = dirname(from).split("/").filter(Boolean)
  const target = to.split("/")
  let shared = 0
  while (shared < base.length && shared < target.length - 1 && base[shared] === target[shared])
    shared++
  return [...base.slice(shared).map(() => ".."), ...target.slice(shared)].join("/")
}
function slug(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9.]+/g, "-")
    .replace(/[.-]{2,}/g, "-")
    .replace(/^[.-]+|[.-]+$/g, "")
}
const destination = (url: string) =>
  /[\s()<>]/.test(url) ? "<" + url.replace(/[<>]/g, encodeURIComponent) + ">" : url

/** Plain text inside generated Markdown. Characters that could start markup are escaped, and nothing else. */
export function markdownText(value: string) {
  return value
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\\`*_[\]<>|~]|&(?=#?\w+;)|!(?=\[)/g, "\\$&")
    .replace(/^(?:[#+=-]|\d+(?=[.)]))/, (start) => (/\d/.test(start) ? start + "\\" : "\\" + start))
}

function repositoryUrl(value: string | undefined) {
  if (!value) return
  if (/^[\w.-]+\/[\w.-]+$/.test(value)) return "https://github.com/" + value.replace(/\.git$/, "")
  const url = URL.parse(value)
  if (url?.protocol !== "https:" || url.username || url.password || url.search || url.hash) return
  return url.href.replace(/\/$/, "").replace(/\.git$/, "")
}
function githubRepository(url: string | undefined) {
  const match = url && /^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)$/.exec(url)
  return match?.[1]
}

interface Frontmatter {
  values: Record<string, unknown>
  /** Line count of the frontmatter block, including both fences. */
  end: number
}
function frontmatter(lines: readonly string[], source: string, required: boolean): Frontmatter {
  if (lines[0]?.replace(/\r$/, "") !== "---") {
    if (required)
      fail("A Skill starts with YAML frontmatter that declares name and description.", source)
    return { values: {}, end: 0 }
  }
  const close = lines.findIndex((line, index) => index > 0 && /^(?:---|\.\.\.)\r?$/.test(line))
  if (close === -1) fail("Close the YAML frontmatter with ---.", source)
  let values: unknown
  try {
    values = parseYaml(lines.slice(1, close).join("\n"), { maxAliasCount: 16 })
  } catch (error) {
    fail("Invalid YAML frontmatter: " + (error as Error).message.split("\n")[0], source)
  }
  if (values === null || values === undefined) values = {}
  if (typeof values !== "object" || Array.isArray(values))
    fail("Frontmatter must be a mapping.", source)
  return { values: values as Record<string, unknown>, end: close + 1 }
}

function skillMetadata(values: Record<string, unknown>, directory: string, source: string) {
  const { name, description, license, compatibility, metadata } = values
  const tools = values["allowed-tools"]
  if (typeof name !== "string" || !skillName.test(name) || name.length > 64)
    fail(
      "name must be 1 to 64 lowercase letters, digits or single hyphens, without a leading or trailing hyphen.",
      source,
      "name",
    )
  if (directory && basename(directory) !== name)
    fail(`name ${name} must match the Skill directory ${basename(directory)}.`, source, "name")
  if (typeof description !== "string" || !description.trim() || description.length > 1024)
    fail("description must be 1 to 1024 characters.", source, "description")
  if (license !== undefined && typeof license !== "string")
    fail("license must be a string.", source, "license")
  if (
    compatibility !== undefined &&
    (typeof compatibility !== "string" || !compatibility.trim() || compatibility.length > 500)
  )
    fail("compatibility must be 1 to 500 characters.", source, "compatibility")
  if (
    metadata !== undefined &&
    (metadata === null ||
      typeof metadata !== "object" ||
      Array.isArray(metadata) ||
      Object.values(metadata).some((value) => typeof value !== "string"))
  )
    fail("metadata must map string keys to string values.", source, "metadata")
  if (tools !== undefined && typeof tools !== "string")
    fail("allowed-tools must be a space-separated string.", source, "allowed-tools")
  return {
    name: name as string,
    description: (description as string).trim(),
    ...(typeof license === "string" && license.trim() && { license: license.trim() }),
    ...(typeof compatibility === "string" && { compatibility: compatibility.trim() }),
    ...(metadata !== undefined && { metadata: { ...(metadata as Record<string, string>) } }),
    ...(typeof tools === "string" && tools.trim() && { allowedTools: tools.trim().split(/\s+/) }),
  }
}

type MarkdownNode = {
  type: string
  url?: string
  children?: MarkdownNode[]
  position?: { start: { offset?: number }; end: { offset?: number } }
}

/** Locate the destination of an inline link, image or definition inside its own source text. */
function destinationRange(raw: string, node: MarkdownNode): [number, number] | undefined {
  const candidates: number[] = []
  if (node.type === "definition") {
    const colon = /^\s*\[(?:[^\]\\]|\\.)*\]:\s*/.exec(raw)
    if (colon) candidates.push(colon[0].length)
  } else if (raw.endsWith(")"))
    for (
      let index = raw.lastIndexOf("](");
      index !== -1;
      index = raw.lastIndexOf("](", index - 1)
    ) {
      let start = index + 2
      while (/\s/.test(raw[start] ?? "")) start++
      candidates.push(start)
      if (index === 0) break
    }
  for (const start of candidates) {
    let end: number
    if (raw[start] === "<") {
      end = raw.indexOf(">", start)
      if (end === -1) continue
      end++
    } else {
      end = start
      let depth = 0
      while (end < raw.length && !/\s/.test(raw[end]!)) {
        if (raw[end] === "\\") end++
        else if (raw[end] === "(") depth++
        else if (raw[end] === ")" && depth-- === 0) break
        end++
      }
    }
    const text = raw.slice(start, end).replace(/^<|>$/g, "")
    let decoded = text.replace(/\\(.)/g, "$1")
    try {
      decoded = decodeURI(decoded)
    } catch {
      /* Compare the escaped form. */
    }
    let expected = node.url ?? ""
    try {
      expected = decodeURI(expected)
    } catch {
      /* Compare the parsed form. */
    }
    if (decoded === expected || text === node.url) return [start, end]
  }
}

interface LinkContext {
  /** Project path of the Markdown file being rewritten. */
  file: string
  /** Project path of the Skill directory. */
  root: string
  /** Markdown documents published for this Skill. */
  documents: ReadonlySet<string>
  /** Return a site path for a file inside the Skill directory, or undefined when it cannot be published. */
  publish(path: string): Promise<string | undefined>
  /** Web URL for a path outside the Skill, relative to the Skill directory, when the repository is known. */
  external(path: string): string | undefined
  warn(message: string): void
}

/** Rewrite relative destinations so every link resolves to a published document, a published file or the repository. */
async function rewriteLinks(text: string, context: LinkContext) {
  const tree = markdownParser.parse(text) as unknown as MarkdownNode
  const edits: { start: number; end: number; value: string }[] = []
  const pending: Promise<void>[] = []
  function visit(node: MarkdownNode) {
    if (
      (node.type === "link" || node.type === "image" || node.type === "definition") &&
      node.url !== undefined &&
      !/^(?:[a-z][a-z0-9+.-]*:|[/?#])/i.test(node.url) &&
      node.position?.start.offset !== undefined &&
      node.position.end.offset !== undefined
    ) {
      const start = node.position.start.offset
      const end = node.position.end.offset
      const raw = text.slice(start, end)
      const url = node.url
      pending.push(
        (async () => {
          const [path, suffix] = /^([^?#]*)(.*)$/.exec(url)!.slice(1) as [string, string]
          let decoded: string | undefined
          try {
            decoded = decodeURIComponent(path)
          } catch {
            /* Report below. */
          }
          const target = decoded === undefined ? undefined : join(dirname(context.file), decoded)
          let next: string | undefined
          if (target !== undefined && context.documents.has(target)) {
            // A published document resolves through its source path.
            const link = relative(context.file, target)
            next = link === path ? undefined : link + suffix
            if (next === undefined) return
          } else if (
            target !== undefined &&
            (target === context.root || target.startsWith(context.root + "/"))
          ) {
            const site = await context.publish(target)
            if (site) next = site + suffix
          }
          if (next === undefined && decoded !== undefined) {
            const repository = context.external(join(dirname(context.file), decoded) ?? decoded)
            if (repository) next = repository + suffix
          }
          const range = destinationRange(raw, node)
          if (next !== undefined && range) {
            edits.push({ start: start + range[0], end: start + range[1], value: destination(next) })
            return
          }
          context.warn(`The link ${url} has no published target and is shown as text.`)
          const label =
            node.type === "definition"
              ? undefined
              : node.type === "image"
                ? /^!\[((?:[^\]\\]|\\.)*)\]/.exec(raw)?.[1]
                : (() => {
                    const first = node.children?.[0]?.position?.start.offset
                    const last = node.children?.at(-1)?.position?.end.offset
                    return first !== undefined && last !== undefined ? text.slice(first, last) : ""
                  })()
          edits.push({ start, end, value: label ?? "" })
        })(),
      )
    }
    if (node.type !== "code" && node.type !== "html") node.children?.forEach(visit)
  }
  visit(tree)
  await Promise.all(pending)
  let result = text
  for (const edit of edits.sort((a, b) => b.start - a.start))
    result = result.slice(0, edit.start) + edit.value + result.slice(edit.end)
  return result
}

type HeadingNode = MarkdownNode & { depth?: number }

/**
 * A page title is the only H1, so a body that still uses H1 for its sections moves every heading down one level.
 * Code, quotes and the original file are unchanged.
 */
function demoteHeadings(text: string) {
  const tree = markdownParser.parse(text) as unknown as { children: HeadingNode[] }
  const headings = tree.children.filter((node) => node.type === "heading")
  if (!headings.some((node) => node.depth === 1)) return text
  let result = text
  for (const node of headings.reverse()) {
    const start = node.position?.start.offset
    const end = node.position?.end.offset
    if (start === undefined || end === undefined || node.depth! >= 6) continue
    const raw = result.slice(start, end)
    const atx = /^( {0,3})(#{1,6})(?=[ \t]|$)/.exec(raw)
    const next = atx
      ? atx[1] + atx[2] + "#" + raw.slice(atx[0].length)
      : "#".repeat(node.depth! + 1) +
        " " +
        raw
          .split("\n")
          .slice(0, -1)
          .map((line) => line.trim())
          .join(" ")
    result = result.slice(0, start) + next + result.slice(end)
  }
  return result
}

interface DiscoveredSkill {
  file: string
  directory: string
  entry: SkillDocsSource
  group: number
  scope: string
}

const templateSource = "@docs-sdk-dev/core/presets"

function linkList(items: readonly SkillReferenceLink[]) {
  return items
    .map(
      (item) =>
        `- [${markdownText(item.title)}](${destination(item.link)}) ${inlineCode(item.path)}`,
    )
    .join("\n")
}

/**
 * Structured page metadata for presentation items: related links under the title and source details beside the
 * outline. The References and Source sections keep the same facts in Markdown, Reader and agent output.
 */
export function skillPresentationMeta(data: SkillPageData) {
  const origin = data.source
  const repository = origin.repository
  const links = [
    ...(repository
      ? [
          {
            label: githubRepository(repository) ? "GitHub" : "Repository",
            href: repository,
            ...(githubRepository(repository) && { icon: "github" }),
          },
        ]
      : []),
    { label: basename(origin.path), href: data.raw },
  ]
  // Reference pages sit under the Skill page, one route segment per folder inside the reference directory.
  const references = data.references.map((reference) => ({
    label: reference.title,
    href:
      "./" +
      reference.path
        .replace(/\.(?:md|markdown)$/i, "")
        .split("/")
        .slice(1)
        .filter(Boolean)
        .map(slug)
        .join("/") +
      "/",
    description: reference.path,
  }))
  // Short values keep the outline column to one line per fact; the full value stays in the tooltip and Markdown.
  const shortLicense = data.license && data.license.length <= 24 ? data.license : undefined
  const license = data.licenseFile
    ? {
        label: shortLicense ?? data.licenseFile.path,
        href: data.licenseFile.url,
        ...(data.license && { description: data.license }),
      }
    : data.license
  const path = origin.path.split("/").slice(-2).join("/")
  return {
    links,
    // `references` is a reserved page field, so the links publish as `skillReferences`.
    ...(references.length && { skillReferences: references }),
    source: {
      ...(repository && {
        Repository: { label: githubRepository(repository) ?? repository, href: repository },
      }),
      Path: origin.url
        ? { label: path, href: origin.url, description: origin.path }
        : { label: path, href: data.raw, description: origin.path },
      Revision: origin.commit ? origin.commit.slice(0, 7) : origin.revision.slice(0, 8),
      ...(license && { License: license }),
    },
  }
}

/** The default Skill page: metadata, install command, original instructions, references and provenance. */
export function skillTemplate(): Template<SkillPageData> {
  const fragment = (markdown: string | undefined, source: string) =>
    markdown ? { markdown, source, literal: true } : null
  return {
    id: "skill-docs.skill",
    source: templateSource,
    revision: "2",
    // On the Web, references and provenance move beside the outline; the sections stay in Markdown.
    presentation: {
      items: {
        references: {
          field: "skillReferences",
          region: "outline.after",
          variant: "list",
          label: "References",
          replaces: "skill-references",
        },
        source: {
          region: "outline.after",
          variant: "properties",
          label: "Source",
          replaces: "skill-source",
        },
      },
    },
    sections: [
      {
        id: "skill-overview",
        build: ({ data, source }) => {
          const parts: string[] = []
          if (data.kind === "reference" && data.skill)
            parts.push(
              `Reference for the [${markdownText(data.skill.title)}](${destination(data.skill.link)}) Skill.`,
            )
          else {
            // The page shows the description below its title.
            const facts = [
              ...(data.title !== data.name ? [`- **Name**: ${inlineCode(data.name)}`] : []),
              ...(data.compatibility
                ? [`- **Compatibility**: ${markdownText(data.compatibility)}`]
                : []),
              ...(data.allowedTools?.length
                ? [`- **Allowed tools**: ${data.allowedTools.map(inlineCode).join(" ")}`]
                : []),
              ...Object.entries(data.metadata ?? {}).map(
                ([key, value]) => `- **${markdownText(key)}**: ${markdownText(value)}`,
              ),
            ]
            if (facts.length) parts.push(facts.join("\n"))
          }
          return fragment(parts.join("\n\n") || undefined, source)
        },
      },
      {
        id: "skill-install",
        title: "Install",
        build: ({ data, source }) =>
          fragment(
            data.kind === "skill" && data.install ? "```sh\n" + data.install + "\n```" : undefined,
            source,
          ),
      },
      { id: "body", build: () => null },
      {
        id: "skill-references",
        title: "References",
        build: ({ data, source }) =>
          fragment(data.references.length ? linkList(data.references) : undefined, source),
      },
      {
        id: "skill-source",
        title: "Source",
        build: ({ data, source }) => {
          const origin = data.source
          const repository =
            origin.repository &&
            `- **Repository**: [${markdownText(githubRepository(origin.repository) ?? origin.repository)}](${destination(origin.repository)})`
          const path = origin.url
            ? `- **Path**: [${inlineCode(origin.path)}](${destination(origin.url)})`
            : `- **Path**: ${inlineCode(origin.path)}`
          const revision = origin.commit
            ? `- **Revision**: ${inlineCode(origin.commit.slice(0, 12))}`
            : `- **Revision**: ${inlineCode("sha256:" + origin.revision.slice(0, 12))}`
          const terms =
            data.license || data.licenseFile
              ? `- **License**: ${[
                  data.license && markdownText(data.license),
                  data.licenseFile &&
                    `[${markdownText(data.licenseFile.path)}](${destination(data.licenseFile.url)})`,
                ]
                  .filter(Boolean)
                  .join(" · ")}`
              : undefined
          const raw = `- **Original**: [${markdownText(basename(origin.path))}](${destination(data.raw)})`
          return fragment(
            [repository, path, revision, terms, raw].filter(Boolean).join("\n"),
            source,
          )
        },
      },
    ],
  }
}

/** The default catalog page: Skills grouped by source, each with its description. */
export function skillCatalogTemplate(): Template<SkillCatalogData> {
  return {
    id: "skill-docs.catalog",
    source: templateSource,
    revision: "1",
    sections: [
      {
        id: "skill-catalog",
        build: ({ data, source }) => {
          const grouped = data.groups.length > 1 || data.groups.some((group) => group.label)
          const blocks = [
            ...(data.description ? [markdownText(data.description)] : []),
            ...data.groups.flatMap((group) => [
              ...(grouped && group.label ? ["## " + markdownText(group.label)] : []),
              group.skills
                .map(
                  (skill) =>
                    `- [**${markdownText(skill.title)}**](${destination(skill.link)})${skill.title === skill.name ? "" : " " + inlineCode(skill.name)}\\\n  ${markdownText(skill.description)}`,
                )
                .join("\n"),
            ]),
          ]
          return blocks.length ? { markdown: blocks.join("\n\n"), source, literal: true } : null
        },
      },
    ],
  }
}

/**
 * Publish Agent Skills as documentation. Each `SKILL.md` becomes a page, each Markdown file under its reference
 * directories becomes a child page, and a catalog lists them. Skill files are displayed as written and never run.
 */
export function skillDocs(options: SkillDocsOptions = {}): Extension {
  const scope = options.scope ?? "skills"
  if (!scope.split("/").every((part) => identifier.test(part)))
    fail("Expected a document scope such as skills or agent/skills.", "skillDocs", "scope")
  if (options.repository !== undefined && !repositoryUrl(options.repository))
    fail("Expected owner/repo or an HTTPS repository URL.", "skillDocs", "repository")
  const entries = options.sources ?? [{}]
  for (const [index, entry] of entries.entries()) {
    const field = "sources." + index
    if (entry.namespace !== undefined && !identifier.test(entry.namespace))
      fail("Expected a namespace such as acme.", "skillDocs", field + ".namespace")
    if (entry.git !== undefined && !identifier.test(entry.git))
      fail("Expected a docs.sources.json name.", "skillDocs", field + ".git")
    if (entry.repository !== undefined && !repositoryUrl(entry.repository))
      fail("Expected owner/repo or an HTTPS repository URL.", "skillDocs", field + ".repository")
  }
  const referenceDirectories = options.referenceDirectories ?? ["references", "reference"]
  const template = options.template ?? skillTemplate()
  const catalogTemplate = options.catalogTemplate ?? skillCatalogTemplate()
  const assetRoot = "skill-files/" + scope
  const catalogFile = ".skill-docs/" + scope + "/index.md"
  const view = options.navigation === undefined ? scope.replaceAll("/", "-") : options.navigation
  const presentation = view === false ? {} : { presentation: { sidebar: view } }

  async function discover(context: SourceAdapterContext) {
    const found: DiscoveredSkill[] = []
    for (const [group, entry] of entries.entries()) {
      const mount = entry.git ? "content/sources/" + entry.git + "/" : ""
      const include =
        typeof entry.include === "string" ? [entry.include] : (entry.include ?? ["**/SKILL.md"])
      const exclude = [
        ...(mount ? [] : defaultExclude),
        ...(typeof entry.exclude === "string" ? [entry.exclude] : (entry.exclude ?? [])),
      ].map((pattern) => mount + pattern)
      const files = new Set<string>()
      for (const pattern of include) {
        if (pattern.startsWith("/") || pattern.split("/").includes(".."))
          fail("Use a glob relative to the project or Git mount.", pattern, "include")
        for (const file of context.glob(mount + pattern, { exclude }))
          if (basename(file) === "SKILL.md") files.add(file)
      }
      if (entry.git && !files.size)
        fail(
          `No SKILL.md in Git source ${entry.git}. Declare providerInputs: true in docs.sources.json and run docs sources sync ${entry.git}.`,
          "docs.sources.json",
        )
      for (const file of [...files].sort())
        found.push({
          file,
          directory: dirname(file),
          entry,
          group,
          scope: entry.namespace ? scope + "/" + entry.namespace : scope,
        })
    }
    return found
  }

  const source = defineSource<SkillPageData | SkillCatalogData>({
    sourceId: scope,
    implementationRevision: JSON.stringify(["skill-docs", 2, scope, entries, referenceDirectories]),
    async load(base) {
      const context = base as SourceAdapterContext
      const skills = await discover(context)
      const declared = context.files.includes("docs.sources.json")
        ? (JSON.parse((await context.read("docs.sources.json")).text) as {
            sources?: Record<string, { repository?: string }>
          })
        : undefined
      const byIdentity = new Map<string, string>()
      for (const skill of skills) {
        const name = basename(skill.directory)
        const key = skill.scope + "/" + name
        const previous = byIdentity.get(key)
        if (previous)
          throw new DocsError(
            "DOCS_SKILL_CONFLICT",
            `Two Skills publish ${key}: ${previous} and ${skill.file}. Give one source a namespace or exclude one.`,
            { source: skill.file },
          )
        byIdentity.set(key, skill.file)
      }
      const records = []
      const diagnostics: { severity: "warning"; code: string; message: string; source: string }[] =
        []
      const catalog: SkillCatalogData["groups"][number]["skills"][number][][] = entries.map(
        () => [],
      )

      for (const skill of skills) {
        const { entry, directory, file } = skill
        const assets = new Map<string, SourceAsset>()
        const input = await context.read(file)
        if (input.text.length > maxText) fail("A SKILL.md may be at most 1 MiB.", file)
        const lines = input.text.split("\n")
        const head = frontmatter(lines, file, true)
        // A Git mount can start inside the Skill, so compare the name with its repository directory.
        const meta = skillMetadata(head.values, dirname(input.git?.path ?? file), file)
        const declaredRepository = entry.git
          ? declared?.sources?.[entry.git]?.repository
          : undefined
        const repository =
          repositoryUrl(entry.repository) ??
          repositoryUrl(declaredRepository) ??
          (entry.git ? undefined : repositoryUrl(options.repository))
        const git = input.git
        const mount = entry.git ? "content/sources/" + entry.git + "/" : ""
        const origin = (path: string, revision: string, provenance?: Provenance["git"]) => {
          const commit = provenance?.commit
          const repoPath = provenance?.path ?? path.slice(mount.length)
          return {
            kind: entry.git ? ("git" as const) : ("local" as const),
            ...(entry.git && { name: entry.git }),
            ...(entry.label && { label: entry.label }),
            ...(repository && { repository }),
            path: repoPath,
            ...(commit &&
              githubRepository(repository) && {
                url: `${repository}/blob/${commit}/${repoPath.split("/").map(encodeURIComponent).join("/")}`,
              }),
            ...(commit && { commit }),
            revision,
          }
        }
        const licenseFile = context.files.find(
          (path) => dirname(path) === directory && license.test(basename(path)),
        )
        if (entry.git && !meta.license && !licenseFile && !entry.license)
          throw new DocsError(
            "DOCS_SKILL_LICENSE",
            `${file} declares no license and has no license file. Confirm you may republish it, then set license on the ${entry.git} source.`,
            { source: file },
          )
        // The Skill page is the index of its own folder, so navigation groups it with its references.
        const skillScope = skill.scope + "/" + meta.name
        const pageScope = (relativePath: string) =>
          [skillScope, ...dirname(relativePath).split("/").slice(1).filter(Boolean).map(slug)].join(
            "/",
          )

        // Reference documents keep the hierarchy inside their reference directory.
        const references = context.files
          .filter(
            (path) =>
              /\.(?:md|markdown)$/i.test(path) &&
              referenceDirectories.some((name) => path.startsWith(directory + "/" + name + "/")) &&
              !path
                .slice(directory.length + 1)
                .split("/")
                .some((part) => part.startsWith(".")),
          )
          .sort()
        const documents = new Set([file, ...references])
        const routes = new Map<string, string>()
        for (const path of references) {
          const local = path.slice(directory.length + 1)
          const key =
            pageScope(local) + "/" + slug(basename(local).replace(/\.(?:md|markdown)$/i, ""))
          const previous = routes.get(key) ?? (key === skillScope + "/index" ? file : undefined)
          if (
            previous ||
            !identifier.test(basename(key)) ||
            !pageScope(local)
              .split("/")
              .every((part) => identifier.test(part))
          )
            throw new DocsError(
              "DOCS_SKILL_CONFLICT",
              previous
                ? `${previous} and ${path} publish the same route. Rename one reference file.`
                : `${path} has no portable route name.`,
              { source: path },
            )
          routes.set(key, path)
        }

        const published = new Map<string, string>()
        const publish = async (path: string) => {
          if (published.has(path)) return published.get(path)
          const local = path.slice(directory.length + 1)
          let site: string | undefined
          if (
            local &&
            !local.split("/").some((part) => part.startsWith(".")) &&
            context.files.includes(path)
          ) {
            const file = await context.read(path)
            const bytes = file.bytes?.() ?? new TextEncoder().encode(file.text)
            if (bytes.byteLength <= maxAsset) {
              const target = [
                assetRoot,
                ...(entry.namespace ? [entry.namespace] : []),
                meta.name,
                local,
              ].join("/")
              assets.set(target, { path: target, bytes })
              site = "/" + target.split("/").map(encodeURIComponent).join("/")
            }
          }
          published.set(path, site!)
          return site
        }
        const external = (path: string) => {
          // Only Git sources have a public, pinned location for files outside the Skill.
          if (!git?.commit || !githubRepository(repository)) return
          const repoPath = join(dirname(git.path), relative(file, path))
          return repoPath === undefined
            ? undefined
            : `${repository}/blob/${git.commit}/${repoPath.split("/").map(encodeURIComponent).join("/")}`
        }
        const linkContext = (current: string): LinkContext => ({
          file: current,
          root: directory,
          documents,
          publish,
          external,
          warn: (message) =>
            diagnostics.push({
              severity: "warning",
              code: "DOCS_SKILL_LINK",
              message,
              source: current,
            }),
        })

        const raw = (await publish(file))!
        const licenseLink = licenseFile && (await publish(licenseFile))
        const heading = pageTitleHeading(lines, head.end)
        // A leading H1 that spells the name, such as "Skill Creator", is its display title. Other headings stay in the body.
        const display = heading?.value.replace(/`/g, "").trim()
        const named =
          display !== undefined && display.toLowerCase().replace(/[\s_]+/g, "-") === meta.name
        const title = named ? display : meta.name
        const blank = new Set<number>(Array.from({ length: head.end }, (_, index) => index))
        if (named) blank.add(heading!.line)
        const body = await rewriteLinks(
          demoteHeadings(lines.map((line, index) => (blank.has(index) ? "" : line)).join("\n")),
          linkContext(file),
        )

        const childPages = []
        const referenceLinks: SkillReferenceLink[] = []
        for (const path of references) {
          const local = path.slice(directory.length + 1)
          const document = await context.read(path)
          if (document.text.length > maxText) fail("A reference may be at most 1 MiB.", path)
          const refLines = document.text.split("\n")
          const refHead = frontmatter(refLines, path, false)
          const refHeading = pageTitleHeading(refLines, refHead.end)
          const refTitle =
            (typeof refHead.values.title === "string" && refHead.values.title.trim()) ||
            refHeading?.value.replace(/`/g, "").trim() ||
            basename(local).replace(/\.(?:md|markdown)$/i, "")
          const hidden = new Set<number>(Array.from({ length: refHead.end }, (_, index) => index))
          if (refHeading) hidden.add(refHeading.line)
          referenceLinks.push({ title: refTitle, path: local, link: relative(file, path) })
          const refRaw = (await publish(path))!
          const data: SkillPageData = {
            kind: "reference",
            name: meta.name,
            title: refTitle,
            description: "",
            frontmatter: refHead.values,
            source: origin(path, document.revision, document.git),
            raw: refRaw,
            references: [],
            skill: { title, link: relative(path, file) },
            ...(meta.license && { license: meta.license }),
            ...(licenseFile &&
              licenseLink && { licenseFile: { path: basename(licenseFile), url: licenseLink } }),
          }
          childPages.push({
            path,
            data,
            text: await rewriteLinks(
              demoteHeadings(
                refLines.map((line, index) => (hidden.has(index) ? "" : line)).join("\n"),
              ),
              linkContext(path),
            ),
            revision: document.revision,
            git: document.git,
            scope: pageScope(local),
            id: slug(basename(local).replace(/\.(?:md|markdown)$/i, "")),
            title: refTitle,
          })
        }

        const install =
          options.install === false
            ? undefined
            : options.install
              ? options.install({
                  name: meta.name,
                  repository,
                  source: origin(file, input.revision, git),
                })
              : repository &&
                `npx skills add ${githubRepository(repository) ?? repository} --skill ${meta.name}`
        const data: SkillPageData = {
          kind: "skill",
          ...meta,
          title,
          frontmatter: head.values,
          source: origin(file, input.revision, git),
          ...(install && { install }),
          raw,
          ...(licenseFile &&
            licenseLink && { licenseFile: { path: basename(licenseFile), url: licenseLink } }),
          ...(!meta.license && entry.license && { license: entry.license }),
          references: referenceLinks,
        }
        const page = (
          id: string,
          pageScopeValue: string,
          pageTitle: string,
          path: string,
          text: string,
          pageData: SkillPageData,
          revision: string,
          provenance: Provenance["git"] | undefined,
          description?: string,
        ): PageInput => ({
          id,
          ...(id === "index" && { placementRoute: "/" + pageScopeValue + "/" }),
          scope: pageScopeValue,
          title: pageTitle,
          file: path,
          text,
          literal: true,
          sourceRevision: revision,
          ...(description && { description }),
          ...(provenance && { git: provenance }),
          meta: {
            template: template.id,
            data: pageData,
            ...skillPresentationMeta(pageData),
            ...presentation,
          },
        })
        records.push({
          id: meta.name,
          title,
          source: file,
          data,
          assets: [...assets.values()],
          document: page(
            "index",
            skillScope,
            title,
            file,
            body,
            data,
            input.revision,
            git,
            meta.description,
          ),
        })
        for (const child of childPages)
          records.push({
            id: child.id,
            title: child.title,
            source: child.path,
            data: child.data,
            document: page(
              child.id,
              child.scope,
              child.title,
              child.path,
              child.text,
              child.data,
              child.revision,
              child.git,
            ),
          })
        catalog[skill.group]!.push({
          name: meta.name,
          title,
          description: meta.description,
          link: relative(catalogFile, file),
          references: references.length,
        })
      }
      const data: SkillCatalogData = {
        title: options.title ?? "Skills",
        ...(options.description && { description: options.description }),
        groups: entries
          .map((entry, index) => ({
            ...(entry.label && { label: entry.label }),
            skills: catalog[index]!,
          }))
          .filter((group) => group.skills.length),
      }
      records.push({
        id: "index",
        title: data.title,
        source: catalogFile,
        data,
        document: {
          id: "index",
          scope,
          title: data.title,
          file: catalogFile,
          placementRoute: "/" + scope + "/",
          literal: true,
          meta: { template: catalogTemplate.id, data, ...presentation },
        } satisfies PageInput,
      })
      return { records, diagnostics }
    },
  })

  return defineExtension({
    id: "docs-sdk/skill-docs",
    version: "1",
    ...(options.instance && { instance: options.instance }),
    templates: [
      template as TemplateDefinition<unknown>,
      catalogTemplate as TemplateDefinition<unknown>,
    ],
    collections: [defineCollection({ id: scope, scope, from: source })],
    ...(view !== false && {
      navigation: {
        views: {
          [view]: [
            nav.directory(scope, {
              index: scope + "/index",
              title: options.title ?? "Skills",
              indexTitles: true,
            }),
          ],
        },
      },
    }),
  })
}

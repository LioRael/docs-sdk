import type { HostOperation } from "./operations-contracts.js"
import { readContextExcerpt } from "@docs-sdk-dev/node/internal/mcp"
import { retrievalHit } from "@docs-sdk-dev/reader/retrieval"
import type { InstallationRead } from "@docs-sdk-dev/reader/node"
import { contextualSearch, localeDimension, projectReadingChoices } from "@docs-sdk-dev/reader"
import { realpath } from "node:fs/promises"
import { isAbsolute, relative, resolve, sep } from "node:path"
import {
  canonicalJson,
  documentEntityId,
  sectionEntityId,
  variantId,
  defineOperation,
  DocsError,
  type Context,
  type Identity,
  type JsonSchema,
} from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import { sharedPageContext, createReader } from "@docs-sdk-dev/reader"

import { type Host } from "./operations-contracts.js"
import { text, context, paths, documentIdentity } from "./operations-schemas.js"
import { publicationFor, verifiedInventory, searchIndex } from "./operations-publication-reader.js"

type LocaleEvidence = Pick<Manifest, "dimensionPolicy"> & {
  documents: readonly { identity: Pick<Identity, "dimensions"> }[]
}
const publishedLocales = new WeakMap<LocaleEvidence, readonly string[]>()

/** A conservative hint for local Agent discovery, not a new edition policy. */
export function suggestAgentLocale(
  manifest: LocaleEvidence,
  query: string,
  context: Context,
): Context {
  const axis = localeDimension(manifest.dimensionPolicy)
  if (
    Object.hasOwn(context, axis) ||
    /英文|英语|日文|日语|in English|in Japanese|in Korean|[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/iu.test(
      query,
    ) ||
    !/(?:怎么|如何|哪些|文档|设置|请|浏览器|读写|不会|是否)/u.test(query) ||
    (query.match(/\p{Script=Han}/gu)?.length ?? 0) < 6
  )
    return context
  let locales = publishedLocales.get(manifest)
  if (!locales) {
    locales = [
      ...new Set(manifest.documents.flatMap(({ identity }) => identity.dimensions?.[axis] ?? [])),
    ]
    publishedLocales.set(manifest, locales)
  }
  const candidates = locales.filter((locale) => /^zh(?:-|_|$)/i.test(locale))
  return candidates.length === 1 ? { ...context, [axis]: candidates[0]! } : context
}

interface InstalledQuery {
  package?: string
  export?: string
  context?: Context
}

interface ContextBatch {
  from: string[]
  queries: InstalledQuery[]
  view?: "sources" | "full"
}

async function installedDirectory(
  host: Host,
  from = ".",
  onInstallation?: (read: InstallationRead) => void,
) {
  if (host.publication)
    throw new DocsError(
      "DOCS_CONTEXT_REMOTE",
      "Installed documentation are read from a local project, not a published site.",
      { field: "input" },
    )
  const base = await realpath(host.root)
  const directory = await realpath(resolve(base, from))
  const path = relative(base, directory)
  if (path === ".." || path.startsWith(".." + sep) || isAbsolute(path))
    throw new DocsError(
      "DOCS_CONTEXT_DIRECTORY",
      "The consumer directory must be inside the project.",
      { field: "input.from" },
    )
  const options = {
    projectRoot: base,
    onInstallation,
    remoteBases: process.env.DOCS_SDK_REMOTE_BASE ? [process.env.DOCS_SDK_REMOTE_BASE] : [],
  }

  return { directory, options }
}

async function installedContext(
  location: Awaited<ReturnType<typeof installedDirectory>>,
  input: InstalledQuery,
) {
  const { directory, options } = location
  const requested = input.context ?? {}
  const loadLinker = () =>
    import("@docs-sdk-dev/linker").catch((error) => {
      if (
        error?.code === "ERR_MODULE_NOT_FOUND" &&
        error.message.startsWith("Cannot find package '@docs-sdk-dev/linker'")
      )
        throw new DocsError(
          "DOCS_LINKER_MISSING",
          "Install @docs-sdk-dev/linker alongside the CLI to resolve document imports.",
        )
      throw error
    })
  const { discoverDocumentation } = await import("@docs-sdk-dev/reader/node")
  const dependency = await discoverDocumentation(directory, input.package!, options)
  if (dependency.status !== "opened") return dependency
  const content = await dependency.readExport(input.export!, requested)
  if (content.status !== "exact" || !Object.keys(dependency.imports ?? {}).length) return content
  const imports = await (
    await loadLinker()
  ).resolveModuleImports(dependency, { ...options, context: requested })
  return imports.status === "exact"
    ? { ...content, imports }
    : { status: "unresolved-imports", imports }
}

type InstalledResult = Awaited<ReturnType<typeof installedContext>>

type MarkdownEvidence = Extract<InstalledResult, { status: "exact"; kind: "markdown" }>

function sourceText(content: MarkdownEvidence) {
  const { value, ...receipt } = content
  return { ...receipt, markdown: value.markdown, provenance: value.provenance }
}

function sourceView(result: InstalledResult) {
  if (result.status === "exact") {
    if ("kind" in result && result.kind === "markdown") return sourceText(result)
  }
  return result
}

async function batchContext(host: Host, batch: ContextBatch) {
  const count = batch.from.length * batch.queries.length
  if (!count || count > 64)
    throw new DocsError(
      "DOCS_CONTEXT_BATCH_SIZE",
      "Supply between 1 and 64 consumer/query pairs.",
      { field: "input.batch" },
    )
  const evidence: (InstalledResult | ReturnType<typeof sourceView>)[] = []
  const indices = new Map<string, number>()
  const consumers = []
  for (const from of batch.from) {
    const reads = new Map<string, InstallationRead>()
    const record = (read: InstallationRead) => {
      const relativePath = (path: string) =>
        relative(location.options.projectRoot, path).split(sep).join("/") || "."
      const entry = {
        ...read,
        from: relativePath(read.from),
        ...(read.manifest && { manifest: relativePath(read.manifest) }),
      }
      reads.set(canonicalJson(entry), entry)
    }
    const location = await installedDirectory(
      host,
      from,
      batch.view === "sources" ? record : undefined,
    )
    const results = []
    for (const query of batch.queries) {
      const resolved = await installedContext(location, query)
      const result = batch.view === "sources" ? sourceView(resolved) : resolved
      const key = canonicalJson(result)
      let index = indices.get(key)
      if (index === undefined) {
        index = evidence.length
        indices.set(key, index)
        evidence.push(result)
      }
      results.push(index)
    }
    consumers.push({
      from,
      results,
      ...(batch.view === "sources" && { installations: [...reads.values()] }),
    })
  }
  return { status: "resolved", queries: batch.queries, consumers, evidence }
}

const installedSelectors: JsonSchema[] = [
  {
    required: ["package", "export"],
    additionalProperties: false,
    properties: { package: text, export: text, context },
  },
]

const contextBatch: JsonSchema = {
  type: "object",
  required: ["from", "queries"],
  additionalProperties: false,
  description:
    "One to 64 consumer/query pairs. Each consumer's result indices refer to complete deduplicated evidence, in query order.",
  properties: {
    view: { enum: ["full", "sources"] },
    from: paths,
    queries: { type: "array", items: { type: "object", oneOf: installedSelectors } },
  },
}

const limit: JsonSchema = {
  type: "integer",
  minimum: 1,
  maximum: 3,
  description: "Number of matching excerpts to read. Default 3.",
}

const view: JsonSchema = {
  enum: ["full", "compact"],
  description:
    "Compact keeps excerpts, citations, selected context and fallbacks; omits duplicate metadata.",
}

export const contextOperations = [
  defineOperation({
    id: "docs.context",
    version: 1,
    reads: ["output", "upstream", "sources"],
    projectCode: "none",
    summary:
      "Resolve applicable knowledge from the published project or a public documentation export of an installed package. Inspect a logical document to explain its scoped dimensions, editions, provenance and fallbacks.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: {
      type: "object",
      additionalProperties: false,
      properties: {
        batch: contextBatch,
        document: documentIdentity,
        query: text,
        project: {
          ...text,
          description: "Infer reading preferences from a local consumer directory.",
        },
        limit,
        view,
        context,
        page: { ...text, description: "Shared Site URL or route in the local publication." },
        package: text,
        export: text,
        from: {
          ...text,
          description: "Consumer directory inside the project. Defaults to the project root.",
        },
      },
      oneOf: [
        {
          required: ["document"],
          additionalProperties: false,
          properties: { document: documentIdentity, context },
        },
        { required: ["batch"], additionalProperties: false, properties: { batch: contextBatch } },
        {
          required: ["query"],
          additionalProperties: false,
          properties: { query: text, context, limit, view },
        },
        {
          required: ["query", "project"],
          additionalProperties: false,
          properties: { query: text, project: text, context, limit, view },
        },
        {
          required: ["query", "page"],
          additionalProperties: false,
          properties: { query: text, page: text, limit, view },
        },
        {
          required: ["package", "export"],
          additionalProperties: false,
          properties: { package: text, export: text, from: text, context },
        },
      ],
    },
    output: { type: "object", required: ["status"], properties: { status: text } },
    async run(
      input: {
        document?: Identity
        batch?: ContextBatch
        query?: string
        project?: string
        limit?: number
        view?: "full" | "compact"
        page?: string
        context?: Context
        package?: string
        export?: string
        from?: string
        suggestLocale?: boolean
      },
      host: Host,
    ) {
      if (input.document) {
        const publication = await publicationFor(host)
        const reader = createReader(publication.manifest, publication.readText)
        return {
          buildRevision: publication.manifest.buildRevision,
          inventoryRevision: verifiedInventory(publication),
          ...reader.context(input.document, {
            requested: input.context,
            edition: input.document.dimensions,
          }),
        }
      }
      if (input.batch) return batchContext(host, input.batch)
      let requested = input.context ?? {}
      if (input.project) {
        const { inspectProjectContext } = await import("./project-context.js")
        requested = (await inspectProjectContext(host, input.project, input.context)).context
      }
      if (input.package !== undefined) {
        return installedContext(await installedDirectory(host, input.from), input)
      }
      const { search, receipt, manifest, readText } = await searchIndex(host)
      const reader = createReader(manifest, readText)
      let from: Manifest["documents"][number] | undefined
      let remembered: Context | undefined
      if (input.page !== undefined) {
        if (!/^(?:https?:\/\/|\/(?!\/))/.test(input.page))
          throw new DocsError("DOCS_CONTEXT_PAGE", "Expected a Site URL or absolute route.", {
            field: "input.page",
          })
        const url = new URL(input.page, "https://docs.invalid")
        const target = reader.route(url.pathname)
        if (target.status !== "document") return { ...receipt, ...target }
        from = target.document
        if (manifest.dimensionDeclarations?.length) {
          const shared = sharedPageContext(
            {},
            url.searchParams.get("pm"),
            url.searchParams,
            projectReadingChoices(manifest.dimensionDeclarations),
          )
          requested = { ...from.identity.dimensions, ...shared }
          remembered = Object.fromEntries(
            [...url.searchParams]
              .filter(([key]) => key.startsWith("want."))
              .map(([key, value]) => [key.slice(5), value]),
          )
        } else
          requested = sharedPageContext(
            from.identity.dimensions,
            url.searchParams.get("pm"),
            url.searchParams,
            projectReadingChoices(manifest.dimensionDeclarations),
          )
      }
      if (input.suggestLocale && !from && !input.project)
        requested = suggestAgentLocale(manifest, input.query!, requested)
      const scoped = contextualSearch(manifest, reader, requested, from, remembered)
      const documents = scoped.documents
      const gaps = new Map<string, { document: string; status: string; editions: Context[] }>()
      const matches = search.query(
        input.query!,
        manifest.dimensionDeclarations?.length
          ? {
              ...scoped.options,
              limit: input.limit ?? 3,
              preferFileReferences: true,
              preferQueryIntent: true,
            }
          : {
              context: requested,
              limit: input.limit ?? 3,
              preferFileReferences: true,
              preferQueryIntent: true,
              acceptDocument(variant) {
                const document = documents.get(variant)
                if (!document) return false
                const identity = document.identity
                const resolved = reader.resolveCompatible({ ...identity, dimensions: requested })
                if (resolved.status === "exact") return resolved.value.key === document.key
                const id = documentEntityId(identity)
                gaps.set(id, {
                  document: id,
                  status: resolved.status,
                  editions:
                    resolved.status === "ambiguous"
                      ? resolved.candidates
                      : resolved.status === "unsupported-context"
                        ? resolved.available
                        : [],
                })
                return false
              },
            },
      )
      for (const [id, result] of scoped.choices)
        if (!result.document) {
          gaps.set(id, {
            document: id,
            status: result.status,
            editions: result.candidates
              ? [...result.candidates]
              : result.availability.map((page) => page.dimensions),
          })
        }
      const results = await Promise.all(
        matches.results.map(async (match, position) => {
          const document = documents.get(match.document)!
          const resolution = scoped.choices.get(documentEntityId(document.identity))
          const projection = match.projection
            ? reader.projection(document.identity, match.context)
            : document.when
              ? reader.projection(document.identity, resolution?.effective ?? requested)
              : document
          const section = projection?.sections.find((section) => {
            const id = sectionEntityId(document.identity, section.id)
            return (
              variantId(id, match.context) === match.section ||
              variantId(id, document.identity.dimensions) === match.section
            )
          })
          const heading = match.subheading ? match.route.split("#")[1] : undefined
          const excerpt =
            projection &&
            section &&
            (await readContextExcerpt(
              reader,
              projection,
              section,
              input.query!,
              heading,
              scoped.options.locale,
            ))
          if (!excerpt)
            throw new DocsError(
              "DOCS_SEARCH_INVALID",
              "Search result does not match a published section or heading.",
              { source: match.route },
            )
          const route =
            (manifest.basePath ?? "") + projection.route + "#" + (excerpt.heading ?? section.id)
          const { rank, citation } = retrievalHit(
            { ...match, route },
            receipt.buildRevision,
            position + 1,
            receipt.inventoryRevision,
          )
          const excerptResult = {
            route,
            citation,
            markdown: excerpt.markdown,
            truncated: excerpt.truncated,
            ...(resolution?.status === "fallback" && { fallback: resolution.reasons }),
          }
          if (input.view === "compact") return excerptResult
          return {
            ...excerptResult,
            title: match.title,
            rank,
            document: match.document,
            section: match.section,
            context: match.context,
            provenance: section.provenance,
          }
        }),
      )
      return {
        status: results.length ? "found" : "no-applicable-results",
        ...receipt,
        context: requested,
        results,
        ...(input.view !== "compact" || !results.length
          ? { gaps: [...gaps.values()].slice(0, 3) }
          : {}),
        totalGaps: gaps.size,
      }
    },
  }),
] as const satisfies readonly HostOperation[]

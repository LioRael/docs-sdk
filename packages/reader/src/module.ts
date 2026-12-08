import {
  isDocumentProps,
  isComputeArguments,
  isDocumentStateDerivations,
  record,
} from "./content-schema.js"
import { factContext } from "./document-reader.js"
import type { PageReference } from "./references.js"
import { documentEntityId, sectionEntityId, isEntityId, type Context } from "./semantic.js"
import { createSemanticLoader } from "./reader.js"
import { openPinnedReader, type PublicationHost, type Manifest } from "./document-reader.js"

/** A stable public name maps to an identity across editions, optionally restricted to one section. */
export type DocumentExport =
  | { scope: string; id: string; section?: string; component?: true | { file: string } }
  | { entity: string }
export const isSoftwarePackageName = (name: string) =>
  /^(?:@[a-z0-9_~-][a-z0-9._~-]*\/)?[a-z0-9_~-][a-z0-9._~-]*$/i.test(name)
/** Filesystem-safe artifact key scoped to both the resolved edition and the export name. */
export function documentComponentPath(markdown: string, name: string) {
  const key = Array.from(name, (character) => character.codePointAt(0)!.toString(36)).join("-")
  return markdown + ".component-" + key + ".json"
}
export interface ModuleImport {
  package: string
  version: string
  export: string
}
export interface DocumentModule {
  schemaVersion: 1
  software: { name: string; version: string }
  adaptation?: {
    provider: string
    sources: Record<string, { path: string; sha256: string; kind: "markdown" | "declaration" }>
  }
  exports: Record<string, DocumentExport>
  imports?: Record<string, ModuleImport>
}

export function decodeDocumentModule(value: unknown): DocumentModule {
  const object = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === "object" && !Array.isArray(value)
  const string = (value: unknown): value is string => typeof value === "string" && value.length > 0
  if (
    !object(value) ||
    value.schemaVersion !== 1 ||
    !object(value.software) ||
    !string(value.software.name) ||
    !string(value.software.version) ||
    !object(value.exports) ||
    !Object.keys(value.exports).length ||
    Object.entries(value.exports).some(
      ([name, target]) =>
        !string(name) ||
        !object(target) ||
        ("entity" in target
          ? typeof target.entity !== "string" ||
            !isEntityId(target.entity) ||
            "scope" in target ||
            "id" in target ||
            "section" in target ||
            "component" in target
          : !string(target.scope) ||
            !string(target.id) ||
            (target.section !== undefined && !string(target.section)) ||
            (target.component !== undefined &&
              target.component !== true &&
              (!object(target.component) ||
                typeof target.component.file !== "string" ||
                !/^content\/(?:[\w-]+\/)*_shared\/(?:[\w-]+\/)*[\w.-]+\.mdx$/.test(
                  target.component.file,
                )))),
    )
  )
    throw new Error("Invalid version 1 document module or public export.")
  if (value.adaptation !== undefined) {
    const adaptation = value.adaptation
    if (
      !object(adaptation) ||
      !string(adaptation.provider) ||
      !object(adaptation.sources) ||
      Object.keys(value.exports).some(
        (name) => !Object.hasOwn(adaptation.sources as object, name),
      ) ||
      Object.entries(adaptation.sources).some(
        ([name, source]) =>
          !Object.hasOwn(value.exports as object, name) ||
          !object(source) ||
          !string(source.path) ||
          !string(source.sha256) ||
          !/^[0-9a-f]{64}$/.test(source.sha256) ||
          !["markdown", "declaration"].includes(String(source.kind)),
      )
    )
      throw new Error("Invalid third-party adaptation sources.")
  }
  if (
    value.imports !== undefined &&
    (!object(value.imports) ||
      Object.entries(value.imports).some(
        ([name, target]) =>
          !string(name) ||
          !object(target) ||
          !string(target.package) ||
          !isSoftwarePackageName(target.package) ||
          !string(target.version) ||
          !string(target.export),
      ))
  )
    throw new Error(
      "Invalid public document import. Each name needs a package, version range and export.",
    )
  return value as unknown as DocumentModule
}

/** Validate the public contract for every published edition. */
export function validateDocumentExports(module: DocumentModule, manifest: Manifest) {
  const editions = new Map<string, { contexts: Context[]; sections: Map<string, number> }>()
  for (const document of manifest.documents) {
    const key = JSON.stringify([document.identity.scope, document.identity.id])
    const group = editions.get(key) ?? { contexts: [], sections: new Map<string, number>() }
    group.contexts.push(document.identity.dimensions)
    for (const section of document.sections)
      group.sections.set(section.id, (group.sections.get(section.id) ?? 0) + 1)
    editions.set(key, group)
  }
  for (const [name, target] of Object.entries(module.exports)) {
    if ("entity" in target) continue
    const group = editions.get(JSON.stringify([target.scope, target.id]))
    if (
      !group ||
      (target.section !== undefined && group.sections.get(target.section) !== group.contexts.length)
    )
      throw new Error(`Missing document or section for public export ${name}.`)
  }
  return (scope: string, id: string) => editions.get(JSON.stringify([scope, id]))?.contexts ?? []
}

/** Report removals and narrowing that can break an existing name. Internal identity moves are compatible. */
export function compareDocumentExports(
  before: DocumentModule,
  after: DocumentModule,
): {
  name: string
  reason: "removed" | "export-kind-changed" | "entity-type-changed" | "narrowed-to-section"
}[] {
  if (before.software.name !== after.software.name)
    throw new Error("Expected releases of the same software package.")
  type Change = ReturnType<typeof compareDocumentExports>[number]
  return Object.entries(before.exports).flatMap<Change>(([name, old]) => {
    if (!Object.hasOwn(after.exports, name)) return [{ name, reason: "removed" }]
    const updated = after.exports[name]!
    if ("entity" in old !== "entity" in updated) return [{ name, reason: "export-kind-changed" }]
    if ("entity" in old || "entity" in updated) {
      return "entity" in old &&
        "entity" in updated &&
        old.entity.split(":")[0] !== updated.entity.split(":")[0]
        ? [{ name, reason: "entity-type-changed" }]
        : []
    }
    if (old.section === undefined && updated.section !== undefined)
      return [{ name, reason: "narrowed-to-section" }]
    return []
  })
}

function decodeDocumentComponent(value: unknown) {
  if (
    !record(value) ||
    typeof value.markdown !== "string" ||
    typeof value.source !== "string" ||
    (value.derivedState !== undefined && !isDocumentStateDerivations(value.derivedState)) ||
    (value.props !== undefined && !isDocumentProps(value.props)) ||
    (value.state !== undefined && (!record(value.state) || !isComputeArguments(value.state)))
  )
    throw new Error("Invalid published document component.")
  return {
    markdown: value.markdown,
    source: value.source,
    props: value.props,
    state: value.state,
    derivedState: value.derivedState,
  }
}

/** Open data supplied by the host. Browser, embedded, sidecar and HTTP readers use the same export and edition rules. */
export async function openDocumentModule(
  inventoryRevision: string,
  software: DocumentModule["software"],
  host: PublicationHost,
) {
  const pinned = await openPinnedReader(inventoryRevision, host)
  const module = decodeDocumentModule(JSON.parse(await pinned.readText("module.json")))
  if (module.software.name !== software.name || module.software.version !== software.version)
    return { status: "version-conflict" as const, software, documented: module.software }
  const documentContexts = validateDocumentExports(module, pinned.manifest)
  const facts =
    pinned.manifest.semantic && createSemanticLoader(pinned.manifest.semantic, pinned.readText)
  let evidence: Promise<ReturnType<typeof import("./evidence.js").createEvidenceReader>> | undefined
  return {
    status: "opened" as const,
    software,
    inventoryRevision,
    exports: module.exports,
    imports: module.imports,
    ...(module.adaptation && { adaptation: module.adaptation }),
    async evidenceFor(name: string, dimensions: Record<string, string> = {}) {
      if (!Object.hasOwn(module.exports, name)) return { status: "not-found" as const }
      const target = module.exports[name]!
      const entity =
        "entity" in target
          ? target.entity
          : target.section === undefined
            ? documentEntityId(target)
            : sectionEntityId(target, target.section)
      const edition =
        "entity" in target ? undefined : pinned.reader.resolveEdition({ ...target, dimensions })
      if (edition && edition.status !== "exact") return edition
      const selection = edition?.resolution && { resolution: edition.resolution }
      if (edition && !facts && !("entity" in target)) {
        const page = edition.value
        const artifact =
          target.section === undefined
            ? page
            : page.sections.find((section) => section.id === target.section)!
        return {
          status: "published-content" as const,
          entity,
          identity: page.identity,
          mode: page.mode,
          ...selection,
          inventoryRevision,
          contentSha256: pinned.artifact(artifact.markdown).sha256,
          provenance: artifact.provenance,
        }
      }
      evidence ??= import("./evidence.js").then(({ createEvidenceReader }) =>
        createEvidenceReader(pinned, facts),
      )
      return {
        ...(await (
          await evidence
        )(entity, edition?.value.identity.dimensions ?? dimensions)),
        ...selection,
      }
    },
    async exportContexts(name: string): Promise<Context[]> {
      const target = Object.hasOwn(module.exports, name) && module.exports[name]
      if (!target) return []
      const contexts =
        "entity" in target
          ? ((await facts?.entity(target.entity))?.variants.map((v) => v.context) ?? [])
          : documentContexts(target.scope, target.id)
      return contexts.map((context) => ({ ...context }))
    },
    async consumersOf(name: string, dimensions: Record<string, string> = {}) {
      const target = Object.hasOwn(module.exports, name) && module.exports[name]
      if (!target || !("entity" in target) || !facts) return []
      const edges = await facts.relations(target.entity, {
        context: factContext(pinned.reader, target.entity, dimensions),
        direction: "in",
      })
      const consumers = []
      for (const edge of edges) {
        if (!["references", "derivedFrom", "demonstrates", "requires"].includes(edge.type)) continue
        const source = await facts.resolve(edge.source, edge.context ?? dimensions)
        if (source.status !== "exact") continue
        const data = source.value.data as {
          references?: PageReference[]
        } | null
        const expectedPin =
          edge.type === "references" && Array.isArray(data?.references)
            ? data.references.find((ref) => ref.object === target.entity)?.pin
            : undefined
        consumers.push({
          entity: edge.source,
          relation: edge.type,
          provenance: source.value.provenance,
          expectedPin,
        })
      }
      return consumers
    },
    async readComponent(name: string, dimensions: Record<string, string> = {}) {
      const target = Object.hasOwn(module.exports, name) && module.exports[name]
      if (!target || "entity" in target || !target.component) return
      const selected = pinned.reader.resolveEdition({ ...target, dimensions })
      if (selected.status !== "exact") return
      const markdown = target.section
        ? selected.value.sections.find(({ id }) => id === target.section)!.markdown
        : selected.value.markdown
      const path = documentComponentPath(markdown, name)
      const input: unknown = JSON.parse(await pinned.readText(path))
      return { ...decodeDocumentComponent(input), sha256: pinned.artifact(path).sha256 }
    },
    async readExport(name: string, dimensions: Record<string, string> = {}) {
      if (!Object.hasOwn(module.exports, name))
        return { status: "not-found" as const, export: name }
      const target = module.exports[name]!
      const attribution = module.adaptation && {
        provider: module.adaptation.provider,
        source: module.adaptation.sources[name]!,
      }
      if ("entity" in target) {
        if (!facts) throw new Error("Public fact requires a semantic index.")
        const result = await facts.resolve(
          target.entity,
          factContext(pinned.reader, target.entity, dimensions),
        )
        if (result.status !== "exact") return result
        return {
          status: "exact" as const,
          kind: "entity" as const,
          software,
          inventoryRevision,
          export: name,
          entity: target.entity,
          value: result.value,
          ...(attribution && { adaptation: attribution }),
        }
      }
      const result = pinned.reader.resolveEdition({ ...target, dimensions })
      if (result.status !== "exact") return result
      const request =
        result.value.contextVariants || result.value.availability || result.value.when
          ? (result.resolution?.effective ?? dimensions)
          : undefined
      const value = await pinned.reader.read(
        result.value.identity,
        target.section,
        undefined,
        request,
      )
      const projection = pinned.reader.projection(result.value.identity, request)
      if (!value || !projection) throw new Error(`Missing published export ${name}.`)
      const path =
        target.section === undefined
          ? projection.markdown
          : projection.sections.find((section) => section.id === target.section)!.markdown
      return {
        status: "exact" as const,
        kind: "markdown" as const,
        software,
        inventoryRevision,
        export: name,
        ...(attribution && { adaptation: attribution }),
        entity:
          target.section === undefined
            ? documentEntityId(target)
            : sectionEntityId(target, target.section),
        ...(result.resolution && { resolution: result.resolution }),
        route: result.value.route,
        losses: (result.value.losses ?? []).filter(
          (loss) => target.section === undefined || loss.section === target.section,
        ),
        contentSha256: pinned.artifact(path).sha256,
        identity: result.value.identity,
        value,
      }
    },
  }
}

export type OpenDocumentModule = Extract<
  Awaited<ReturnType<typeof openDocumentModule>>,
  { status: "opened" }
>
export type ReadDocumentExport = Awaited<ReturnType<OpenDocumentModule["readExport"]>>

import {
  captureProjectionEvidence,
  restoreProjectionEvidence,
  type ProjectionEvidence,
} from "@docs-sdk-dev/core/internal/projection-evidence"
import { digest } from "./digest.js"
import {
  cloneCompiledDocument,
  createGenerationExecutor,
  type createCompiler,
  type Document,
  type GenerationExecutor,
} from "@docs-sdk-dev/core"
import { createSourceCacheForHost } from "./source-cache.js"
import { deserialize, serialize } from "node:v8"

interface AssemblyStore {
  get(key: string): string | undefined
  set(key: string, value: string): unknown
}

type DocumentEvidence = {
  artifacts: [section: number, artifact: number, evidence: ProjectionEvidence][]
  variants?: (DocumentEvidence | undefined)[]
}

function captureDocumentEvidence(doc: Document): DocumentEvidence | undefined {
  const artifacts: DocumentEvidence["artifacts"] = []
  doc.sections.forEach(({ artifacts: values }, section) => {
    values.forEach((value, artifact) => {
      const evidence = captureProjectionEvidence(value, digest)
      if (evidence) artifacts.push([section, artifact, evidence])
    })
  })
  const variants = doc.contextVariants?.map(({ document }) => captureDocumentEvidence(document))
  return artifacts.length || variants?.some(Boolean) ? { artifacts, variants } : undefined
}

function restoreDocumentEvidence(doc: Document, value: unknown) {
  if (!value || typeof value !== "object") return
  const { artifacts, variants } = value as Partial<DocumentEvidence>
  if (Array.isArray(artifacts))
    for (const item of artifacts) {
      if (!Array.isArray(item)) continue
      const [section, artifact, evidence] = item
      if (
        !Number.isSafeInteger(section) ||
        section < 0 ||
        !Number.isSafeInteger(artifact) ||
        artifact < 0
      )
        continue
      const target = doc.sections[section]?.artifacts?.[artifact]
      if (target) restoreProjectionEvidence(target, evidence, digest)
    }
  if (Array.isArray(variants))
    doc.contextVariants?.forEach(({ document }, i) =>
      restoreDocumentEvidence(document, variants[i]),
    )
}

function readAssembly(store: AssemblyStore | undefined, key: string): Document | undefined {
  const bytes = store?.get(key)
  if (bytes === undefined) return
  try {
    const decoded: unknown = deserialize(Buffer.from(bytes, "base64"))
    const envelope =
      decoded && typeof decoded === "object" && "document" in decoded
        ? (decoded as { document: unknown; evidence?: unknown })
        : undefined
    const document = (envelope ? envelope.document : decoded) as Partial<Document> | null
    if (document && typeof document.route === "string" && Array.isArray(document.sections)) {
      if (envelope) restoreDocumentEvidence(document as Document, envelope.evidence)
      return document as Document
    }
  } catch {
    // An unreadable optimization falls back to the compiler.
  }
}

/** One previous generation of standalone pages. Each compile still checks global routes and links. */
export function createPageAssemblyCache({
  cacheSources = true,
  declarationRoot,
  persisted,
}: {
  cacheSources?: boolean
  declarationRoot?: string
  persisted?: AssemblyStore
} = {}) {
  type Page = Parameters<ReturnType<typeof createCompiler>["page"]>[0]
  let previous = new Map<string, Document>()
  const collections = new Map<
    string,
    { inputs: string; projection: string; documents: Document[] }
  >()
  let collectionsReused = 0,
    collectionsCompiled = 0
  let reused = 0,
    compiled = 0
  return {
    persistent: persisted !== undefined,
    stats: () => ({ reused, compiled }),
    sources: cacheSources ? createSourceCacheForHost({ declarationRoot }) : undefined,
    generation: createGenerationExecutor() as GenerationExecutor,
    collectionStats: () => ({ reused: collectionsReused, compiled: collectionsCompiled }),
    retainCollections(ids: string[]) {
      for (const id of collections.keys()) if (!ids.includes(id)) collections.delete(id)
    },
    collectionMetadata(id: string, inputs: string | undefined) {
      const previous = collections.get(id)
      if (previous && previous.inputs === inputs)
        return previous.documents.map(({ identity, route, dimensionDeclarations }) => ({
          identity,
          route,
          dimensionDeclarations,
        }))
    },
    async collection(
      id: string,
      inputs: () => string | undefined,
      projection: string,
      compile: () => Promise<Document[]>,
    ) {
      const previous = collections.get(id)
      if (previous && previous.inputs === inputs() && previous.projection === projection) {
        collectionsReused++
        return previous.documents.map(cloneCompiledDocument)
      }
      const documents = await compile()
      collectionsCompiled++
      const compiledInputs = inputs()
      if (compiledInputs)
        collections.set(id, {
          inputs: compiledInputs,
          projection,
          documents: documents.map(cloneCompiledDocument),
        })
      else collections.delete(id)
      return documents
    },
    async assemble(
      pages: readonly Page[],
      compile: (page: Page) => Promise<Document>,
      key: (page: Page, index: number) => string | undefined,
      persist = false,
    ) {
      const next = new Map<string, Document>()
      const documents = await Promise.all(
        pages.map(async (page, index) => {
          const identity = key(page, index)
          if (identity === undefined) return compile(page)
          const cached =
            previous.get(identity) ?? (persist ? readAssembly(persisted, identity) : undefined)
          if (cached) {
            reused++
            next.set(identity, cached)
            return cloneCompiledDocument(cached)
          }
          const document = await compile(page)
          compiled++
          next.set(identity, cloneCompiledDocument(document))
          if (persist && persisted && !document.access?.length && !document.accessOrigins?.length) {
            try {
              const evidence = captureDocumentEvidence(document)
              persisted.set(
                identity,
                serialize(evidence ? { document, evidence } : document).toString("base64"),
              )
            } catch {
              // Keep the current build independent of the cache codec.
            }
          }
          return document
        }),
      )
      previous = next
      return documents
    },
  }
}

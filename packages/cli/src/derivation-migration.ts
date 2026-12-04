import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { DocsError, type DerivationPin } from "@docs-sdk-dev/core"
import {
  createSemanticLoader,
  openPinnedReader,
  variantId,
  type SemanticIndex,
} from "@docs-sdk-dev/reader"
import {
  formatDerivationLock,
  type DerivationLock,
} from "@docs-sdk-dev/node/internal/derivation-lock"
import { digest } from "@docs-sdk-dev/node/internal/project"

/** Convert the previously reviewed source revisions in a legacy semantic publication. */
export function migrateTranslationAcknowledgements(index: SemanticIndex): DerivationLock {
  const acknowledgements: Record<string, Record<string, DerivationPin>> = Object.create(null)
  for (const entity of index.entities) {
    if (entity.type !== "document") continue
    for (const variant of entity.variants) {
      const { translation } = variant.data as { translation?: unknown }
      if (translation === undefined) continue
      const invalid = () =>
        new DocsError("DOCS_DERIVATION_MIGRATION", "Malformed legacy translation receipt.", {
          document: variant.variantId,
          source: variant.provenance[0]?.source,
        })
      if (
        !translation ||
        typeof translation !== "object" ||
        !("from" in translation) ||
        !translation.from ||
        typeof translation.from !== "object" ||
        Array.isArray(translation.from) ||
        !Object.keys(translation.from).length ||
        Object.values(translation.from).some((value) => typeof value !== "string") ||
        !("revision" in translation) ||
        typeof translation.revision !== "string" ||
        !translation.revision
      )
        throw invalid()
      const source = variantId(entity.id, { ...variant.context, ...translation.from })
      const edition = entity.variants.find((candidate) => candidate.variantId === source)
      const data = edition?.data as { authored?: unknown } | undefined
      acknowledgements[variant.variantId] = {
        [source]: {
          variant: source,
          domain: "authored",
          version: 1,
          revision: translation.revision,
          ...(data?.authored !== translation.revision && { verification: "unverifiable" }),
        },
      }
    }
  }
  return JSON.parse(formatDerivationLock(acknowledgements)) as DerivationLock
}

export async function migrateDerivations(root: string, directory: string) {
  const readBytes = (path: string) => readFile(resolve(root, directory, path))
  const inventory = await readBytes("artifacts.json")
  const old = await openPinnedReader(digest(inventory), {
    sha256: digest,
    readBytes: (path) => (path === "artifacts.json" ? Promise.resolve(inventory) : readBytes(path)),
  })
  if (!old.manifest.semantic)
    throw new DocsError(
      "DOCS_DERIVATION_MIGRATION",
      "The legacy publication has no semantic index.",
    )
  const index = await createSemanticLoader(old.manifest.semantic, old.readText, {
    digest,
  }).loadAll()
  return migrateTranslationAcknowledgements(index)
}

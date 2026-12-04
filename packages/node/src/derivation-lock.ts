import { DocsError, isEntityId } from "@docs-sdk-dev/core"

export const derivationLockFile = "docs.derivations.json"

export interface DerivationLock {
  readonly schemaVersion: 1
  readonly acknowledgements: Readonly<Record<string, Readonly<Record<string, string>>>>
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isVariant = (value: string) => isEntityId(value.split("@", 1)[0]!) && !/[\r\n\0]/.test(value)

export function readDerivationLock(snapshot: {
  files: ReadonlyMap<string, { text: string }>
}): DerivationLock {
  const source = snapshot.files.get(derivationLockFile)
  if (!source) return { schemaVersion: 1, acknowledgements: {} }
  const invalid = () =>
    new DocsError(
      "DOCS_DERIVATION_LOCK",
      "Expected version 1 derivation acknowledgements keyed by target and source variant.",
      {
        source: derivationLockFile,
      },
    )
  let value: unknown
  try {
    value = JSON.parse(source.text)
  } catch {
    throw invalid()
  }
  if (
    !isObject(value) ||
    value.schemaVersion !== 1 ||
    Object.keys(value).length !== 2 ||
    !isObject(value.acknowledgements) ||
    Object.entries(value.acknowledgements).some(
      ([target, sources]) =>
        !target.startsWith("document:") ||
        !isVariant(target) ||
        !isObject(sources) ||
        Object.entries(sources).some(
          ([source, revision]) => !isVariant(source) || typeof revision !== "string" || !revision,
        ),
    )
  )
    throw invalid()
  return value as unknown as DerivationLock
}

export function formatDerivationLock(acknowledgements: DerivationLock["acknowledgements"]) {
  const ordered = Object.keys(acknowledgements)
    .sort()
    .map((target) => {
      const sources = acknowledgements[target]!
      return [
        target,
        Object.fromEntries(
          Object.keys(sources)
            .sort()
            .map((source) => [source, sources[source]]),
        ),
      ]
    })
  return (
    JSON.stringify({ schemaVersion: 1, acknowledgements: Object.fromEntries(ordered) }, null, 2) +
    "\n"
  )
}

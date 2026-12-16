import { isExactVariantId } from "@docs-sdk-dev/reader"
import {
  DocsError,
  derivationRevisionDomains,
  type DerivationAcknowledgements,
} from "@docs-sdk-dev/core"

export const derivationLockFile = "docs.derivations.json"

export interface DerivationLock {
  readonly schemaVersion: 1
  readonly acknowledgements: DerivationAcknowledgements
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isVariant = (value: string) => !/[\r\n\0]/.test(value) && isExactVariantId(value)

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
          ([source, pin]) =>
            !isVariant(source) ||
            !isObject(pin) ||
            pin.variant !== source ||
            pin.version !== 1 ||
            !derivationRevisionDomains.some((domain) => domain === pin.domain) ||
            typeof pin.revision !== "string" ||
            !pin.revision ||
            (pin.verification !== undefined && pin.verification !== "unverifiable") ||
            Object.keys(pin).some(
              (key) => !["variant", "domain", "version", "revision", "verification"].includes(key),
            ),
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
            .map((source) => [source, sources[source]] as const),
        ),
      ] as const
    })
  return (
    JSON.stringify({ schemaVersion: 1, acknowledgements: Object.fromEntries(ordered) }, null, 2) +
    "\n"
  )
}

import { DocsError, type Provenance } from "./model.js"
import type { Context, EntityType, EntityVariant, Relation, RelationType, SemanticEntity, SemanticIndex } from "./semantic.js"

export type ContractSeverity = "error" | "warning"

/** What a contract check may read: the in-memory semantic reader satisfies it. */
export interface ContractView {
  entity(id: string): SemanticEntity | null
  relations(id: string, options?: { type?: RelationType; direction?: "out" | "in"; context?: Context }): Relation[]
}

/**
 * A verifiable promise about documentation. `check` returns a message when the variant breaks the promise, or null.
 * Rules must be deterministic facts about the semantic model, not taste.
 */
export interface Contract {
  id: string
  description: string
  appliesTo: EntityType
  severity: ContractSeverity
  check(target: { entity: SemanticEntity; variant: EntityVariant }, view: ContractView): string | null
}

/** Per-project settings. An exception names an entity ID (all variants) or a variant ID, with a reason. */
export type ContractConfig = Record<string, {
  severity?: ContractSeverity | "off"
  exceptions?: readonly { entity: string; reason: string }[]
}>

export interface ContractFinding {
  contract: string
  severity: ContractSeverity
  /** Variant ID of the entity that breaks the contract, or the waived entity for a stale exception. */
  entity: string
  message: string
  evidence: Provenance[]
  /** The reason of the exception that waives this finding. Waived findings never fail a check. */
  waived?: string
}

export interface ContractReport {
  schemaVersion: 1
  status: "pass" | "fail"
  checked: number
  summary: { errors: number; warnings: number; waived: number }
  findings: ContractFinding[]
}

/** Shared dimensions agree. A locale-independent component is documented by any locale's section. */
const compatible = (left: Context | undefined, right: Context) =>
  !left || Object.entries(left).every(([key, value]) => !(key in right) || right[key] === value)
const has = (view: ContractView, id: string, type: RelationType, from: EntityType, context: Context) =>
  view.relations(id, { type, direction: "in" })
    .some(relation => compatible(relation.context, context) && view.entity(relation.source)?.type === from)

export const builtInContracts: readonly Contract[] = [
  {
    id: "component-documented", appliesTo: "component", severity: "error",
    description: "Every component is the source of at least one published section.",
    check: ({ entity, variant }, view) => has(view, entity.id, "derivedFrom", "section", variant.context) ? null
      : `${entity.id} has no section derived from it, so no page documents it.`,
  },
  {
    id: "component-has-example", appliesTo: "component", severity: "warning",
    description: "Every component has at least one example that demonstrates it.",
    check: ({ entity, variant }, view) => has(view, entity.id, "demonstrates", "example", variant.context) ? null
      : `${entity.id} has no example that demonstrates it.`,
  },
  {
    id: "api-documented", appliesTo: "api", severity: "error",
    description: "Every API operation is the source of at least one published section.",
    check: ({ entity, variant }, view) => has(view, entity.id, "derivedFrom", "section", variant.context) ? null
      : `${entity.id} has no section derived from it, so no page documents it.`,
  },
  {
    id: "field-has-description", appliesTo: "field", severity: "warning",
    description: "Every API schema field has a description in the specification.",
    check: ({ entity, variant }) => {
      const { description, name } = variant.data as { description?: string; name?: string }
      return description?.trim() ? null : `Field ${name ?? entity.id} has no description. Add one to the schema property.`
    },
  },
  {
    id: "projection-complete", appliesTo: "section", severity: "warning",
    description: "Every target can express the section's content. Deliberate reductions such as interactive examples are not findings.",
    check: ({ variant }) => {
      const losses = ((variant.data as { losses?: { severity: string; target: string; source: string; line?: number; message: string }[] }).losses ?? [])
        .filter(loss => loss.severity === "warning")
      return losses.length ? losses.map(loss => `${loss.target} at ${loss.source}${loss.line ? `:${loss.line}` : ""}: ${loss.message}`).join(" ") : null
    },
  },
  {
    id: "translation-current", appliesTo: "document", severity: "warning",
    description: "A translated edition was made from the current authored content of its source edition.",
    check: ({ entity, variant }, view) => {
      const { translation } = variant.data as { translation?: { from: Context; revision: string } }
      if (!translation) return null
      const context = { ...variant.context, ...translation.from }
      const source = view.entity(entity.id)?.variants.find(item => Object.keys(context).length === Object.keys(item.context).length
        && Object.entries(context).every(([key, value]) => item.context[key] === value))
      if (!source) return `${variant.variantId} translates an edition (${JSON.stringify(translation.from)}) that does not exist.`
      const current = (source.data as { authored?: string }).authored
      return current === translation.revision ? null
        : `${variant.variantId} was translated from an older ${source.variantId}. Review what changed there, update the translation, then record ${current} as its revision: translatedFrom in the page's frontmatter, or translation.revision on a collection entry.`
    },
  },
  {
    id: "prop-has-description", appliesTo: "prop", severity: "warning",
    description: "Every prop has a description in its source.",
    check: ({ entity, variant }) => {
      const { description, name } = variant.data as { description?: string; name?: string }
      return description?.trim() ? null : `Prop ${name ?? entity.id} has no description. Add a JSDoc comment to its declaration.`
    },
  },
]

/**
 * Check contracts against a semantic index. `only` limits the check to the given variant IDs, for changed-only runs.
 * Configuration mistakes (unknown contract, exception without reason) throw, since a silently ignored rule is worse
 * than a failed check.
 */
export function checkContracts(index: SemanticIndex, view: ContractView, options: {
  contracts?: readonly Contract[]; config?: ContractConfig; only?: ReadonlySet<string>
} = {}): ContractReport {
  const contracts = options.contracts ?? builtInContracts
  const config = options.config ?? {}
  const known = new Set(contracts.map(contract => contract.id))
  for (const [id, settings] of Object.entries(config)) {
    if (!known.has(id)) throw new DocsError("DOCS_CONTRACT_CONFIG", `Unknown documentation contract ${id}. Known: ${[...known].join(", ")}.`, { field: id })
    for (const exception of settings.exceptions ?? [])
      if (!exception.reason?.trim())
        throw new DocsError("DOCS_CONTRACT_CONFIG", `Exception for ${exception.entity} in ${id} needs a reason.`, { field: `${id}.exceptions` })
  }

  const findings: ContractFinding[] = []
  let checked = 0
  for (const contract of contracts) {
    const settings = config[contract.id] ?? {}
    if (settings.severity === "off") continue
    const severity = settings.severity ?? contract.severity
    const exceptions = settings.exceptions ?? []
    const used = new Set<number>()
    for (const entity of index.entities) {
      if (entity.type !== contract.appliesTo) continue
      for (const variant of entity.variants) {
        const exception = exceptions.findIndex(item => item.entity === entity.id || item.entity === variant.variantId)
        if (options.only && !options.only.has(variant.variantId)) {
          if (exception !== -1) used.add(exception)
          continue
        }
        checked++
        const message = contract.check({ entity, variant }, view)
        if (exception !== -1) used.add(exception)
        if (!message) continue
        findings.push({ contract: contract.id, severity, entity: variant.variantId, message, evidence: variant.provenance,
          ...(exception === -1 ? {} : { waived: exceptions[exception]!.reason }) })
      }
    }
    // An exception that matches no current violation hides nothing today and would hide a future regression.
    for (const [position, exception] of exceptions.entries()) {
      const matching = findings.some(finding => finding.contract === contract.id && finding.waived !== undefined
        && (finding.entity === exception.entity || finding.entity.split("@")[0] === exception.entity))
      if ((!options.only || used.has(position)) && !matching) findings.push({ contract: contract.id, severity: "warning",
        entity: exception.entity, message: `The exception for ${exception.entity} waives nothing. Remove it.`, evidence: [] })
    }
  }
  const open = findings.filter(finding => finding.waived === undefined)
  const summary = { errors: open.filter(finding => finding.severity === "error").length,
    warnings: open.filter(finding => finding.severity === "warning").length,
    waived: findings.length - open.length }
  return { schemaVersion: 1, status: summary.errors ? "fail" : "pass", checked, summary,
    findings: findings.sort((left, right) => left.contract < right.contract ? -1 : left.contract > right.contract ? 1
      : left.entity < right.entity ? -1 : left.entity > right.entity ? 1 : 0) }
}

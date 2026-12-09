import {
  canonicalJson,
  entityRevision,
  matchesEntityPin,
  type PageReference,
} from "@docs-sdk-dev/reader"
import { readFactScalar } from "@docs-sdk-dev/reader/composition"
import { pageFields } from "./metadata-authoring.js"
import { DocsError, isDocsError, type Provenance } from "./model.js"
import { isEntityId, resolveContext } from "./semantic.js"
import type {
  Context,
  EntityType,
  EntityVariant,
  Relation,
  RelationType,
  SemanticEntity,
  SemanticIndex,
} from "./semantic.js"

export type ContractSeverity = "error" | "warning"

/** Edit distance between two short words. */
function distance(left: string, right: string) {
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let row = 1; row <= left.length; row++) {
    const current = [row]
    for (let column = 1; column <= right.length; column++)
      current[column] = Math.min(
        previous[column]! + 1,
        current[column - 1]! + 1,
        previous[column - 1]! + (left[row - 1] === right[column - 1] ? 0 : 1),
      )
    previous = current
  }
  return previous[right.length]!
}

/** What a contract check may read: the in-memory semantic reader satisfies it. */
export interface ContractView {
  entity(id: string): SemanticEntity | null
  relations(
    id: string,
    options?: { type?: RelationType; direction?: "out" | "in"; context?: Context },
  ): Relation[]
}

/**
 * A verifiable promise about documentation. `check` returns a message when the variant breaks the promise, or null.
 * Rules must be deterministic facts about the semantic model, not taste.
 */
export interface Contract {
  id: string
  description: string
  appliesTo: EntityType
  /** Require this specific subject and check each of its published editions. */
  subject?: string
  severity: ContractSeverity
  check(
    target: { entity: SemanticEntity; variant: EntityVariant },
    view: ContractView,
    context?: { derivationIssues: ReadonlyMap<string, string[]> },
  ): string | null
}

/** Check literal, type-sensitive expectations against the public fields of a semantic fact. */
export function defineClaim(options: {
  ref: string
  assert: Readonly<Record<string, string | number | boolean>>
  id?: string
  severity?: ContractSeverity
}): Contract {
  const { ref } = options
  if (!isEntityId(ref))
    throw new DocsError("DOCS_CONTRACT_CONFIG", "A claim needs a typed entity ID.")
  const assertions = Object.entries(options.assert).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  if (
    !assertions.length ||
    assertions.some(
      ([key, value]) =>
        !/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/.test(key) ||
        !(typeof value === "string" || typeof value === "boolean" || Number.isFinite(value)),
    )
  )
    throw new DocsError("DOCS_CONTRACT_CONFIG", "A claim needs named scalar expectations.")
  const id = options.id ?? "claim:" + ref + ":" + assertions.map(([key]) => key).join(",")
  return {
    id,
    subject: ref,
    appliesTo: ref.split(":")[0]!,
    severity: options.severity ?? "error",
    description: "Check " + ref + " against " + JSON.stringify(Object.fromEntries(assertions)),
    check: ({ variant }) => {
      const issues: string[] = []
      for (const [selector, expected] of assertions) {
        try {
          const actual = readFactScalar(variant.data, ref, selector, id)
          if (actual !== expected)
            issues.push(
              selector +
                " expected " +
                JSON.stringify(expected) +
                ", found " +
                JSON.stringify(actual),
            )
        } catch (error) {
          if (!isDocsError(error) || error.code !== "DOCS_CONTENT_SELECTOR") throw error
          issues.push(error.message)
        }
      }
      return issues.length ? issues.join(". ") : null
    },
  }
}

/** Per-project settings. An exception names an entity ID (all variants) or a variant ID, with a reason. */
export type ContractConfig = Record<
  string,
  {
    severity?: ContractSeverity | "off"
    exceptions?: readonly { entity: string; reason: string }[]
  }
>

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
const has = (
  view: ContractView,
  id: string,
  type: RelationType,
  from: EntityType,
  context: Context,
) =>
  view
    .relations(id, { type, direction: "in" })
    .some(
      (relation) =>
        compatible(relation.context, context) && view.entity(relation.source)?.type === from,
    )

export const builtInContracts: readonly Contract[] = [
  {
    id: "component-documented",
    appliesTo: "component",
    severity: "error",
    description:
      "Every component has a derived section or an explicit document or facts-only catalog that includes it.",
    check: ({ entity, variant }, view) =>
      has(view, entity.id, "derivedFrom", "section", variant.context) ||
      has(view, entity.id, "references", "document", variant.context) ||
      has(view, entity.id, "contains", "catalog", variant.context)
        ? null
        : `${entity.id} has no derived section or document declaring it as a subject.`,
  },
  {
    id: "component-has-example",
    appliesTo: "component",
    severity: "warning",
    description: "Every component has at least one example that demonstrates it.",
    check: ({ entity, variant }, view) =>
      has(view, entity.id, "demonstrates", "example", variant.context)
        ? null
        : `${entity.id} has no example that demonstrates it.`,
  },
  {
    id: "api-documented",
    appliesTo: "api",
    severity: "error",
    description:
      "Every API operation has a derived section or an explicit document or facts-only catalog that includes it.",
    check: ({ entity, variant }, view) =>
      has(view, entity.id, "derivedFrom", "section", variant.context) ||
      has(view, entity.id, "references", "document", variant.context) ||
      has(view, entity.id, "contains", "catalog", variant.context)
        ? null
        : `${entity.id} has no derived section or document declaring it as a subject.`,
  },
  {
    id: "field-has-description",
    appliesTo: "field",
    severity: "warning",
    description: "Every API schema field has a description in the specification.",
    check: ({ entity, variant }) => {
      const { description, name } = variant.data as { description?: string; name?: string }
      return description?.trim()
        ? null
        : `Field ${name ?? entity.id} has no description. Add one to the schema property.`
    },
  },
  {
    id: "projection-complete",
    appliesTo: "section",
    severity: "warning",
    description:
      "Every target can express the section's content. Deliberate reductions such as interactive examples are not findings.",
    check: ({ variant }) => {
      const losses = (
        (
          variant.data as {
            losses?: {
              severity: string
              target: string
              source: string
              line?: number
              message: string
            }[]
          }
        ).losses ?? []
      ).filter((loss) => loss.severity === "warning")
      return losses.length
        ? losses
            .map(
              (loss) =>
                `${loss.target} at ${loss.source}${loss.line ? `:${loss.line}` : ""}: ${loss.message}`,
            )
            .join(" ")
        : null
    },
  },
  {
    id: "derivation-current",
    appliesTo: "document",
    severity: "warning",
    description: "A derived edition has acknowledged each current source revision.",
    check: ({ variant }, _view, context) =>
      context?.derivationIssues.get(variant.variantId)?.join(" ") ?? null,
  },
  {
    id: "reference-current",
    appliesTo: "document",
    severity: "warning",
    description:
      "Every entity a page references exists, and a pinned revision is the entity's current one.",
    check: ({ variant }, view) => {
      const { references } = variant.data as {
        references?: PageReference[]
      }
      const problems = (references ?? []).flatMap((reference) => {
        const target = view.entity(reference.object)
        if (!target) return [`${reference.object} does not exist; fix or remove the reference.`]
        const resolution = resolveContext(target.variants, variant.context)
        if (resolution.status !== "exact")
          return [`${reference.object} cannot resolve for this page (${resolution.status}).`]
        const edition = resolution.value
        if (!reference.pin || matchesEntityPin(reference.pin, edition)) return []
        const { domain } = reference.pin
        const revision = entityRevision(edition, domain)
        return [
          revision
            ? `${reference.object} changed since review. Review ${edition.variantId}, then pin its ${domain} revision ${revision}.`
            : `${edition.variantId} has no ${domain} revision to verify against the pin.`,
        ]
      })
      return problems.length ? problems.join(" ") : null
    },
  },
  {
    id: "page-fields-known",
    appliesTo: "document",
    severity: "warning",
    description:
      "A page's own frontmatter fields are not misspellings of the fields Docs SDK reads.",
    check: ({ variant }) => {
      const { meta } = variant.data as { meta?: Record<string, unknown> }
      const typos = Object.keys(meta ?? {}).flatMap((key) => {
        // One letter off for short fields such as id and slug, two for longer ones: kind is not a typo of id.
        const match =
          pageFields.find(
            (field) =>
              key.toLowerCase() !== field.toLowerCase() &&
              distance(key.toLowerCase(), field.toLowerCase()) <= (field.length <= 4 ? 1 : 2),
          ) ??
          pageFields.find((field) => key !== field && key.toLowerCase() === field.toLowerCase())
        return match ? [`${key} looks like ${match}`] : []
      })
      return typos.length
        ? `${typos.join("; ")}. Rename the field, or waive this finding if it is a field of your own.`
        : null
    },
  },
  {
    id: "prop-has-description",
    appliesTo: "prop",
    severity: "warning",
    description: "Every prop has a description in its source.",
    check: ({ entity, variant }) => {
      const { description, name } = variant.data as { description?: string; name?: string }
      return description?.trim()
        ? null
        : `Prop ${name ?? entity.id} has no description. Add a JSDoc comment to its declaration.`
    },
  },
]

/**
 * Check contracts against a semantic index. `only` limits the check to the given variant IDs, for changed-only runs.
 * Stale exception diagnostics are scoped to changed targets. When an exception spans editions, its status also
 * considers matching violations in editions outside the selected set.
 * Configuration errors throw.
 */
export function checkContracts(
  index: SemanticIndex,
  view: ContractView,
  options: {
    contracts?: readonly Contract[]
    additionalContracts?: readonly Contract[]
    config?: ContractConfig
    only?: ReadonlySet<string>
    derivations?: readonly {
      status: "missing" | "untracked" | "stale" | "current" | "unverifiable"
      missing?: "source" | "target"
      target: { variantId: string }
      source: { variantId: string }
      overlay?: { source: string; pending: readonly (readonly string[])[] }
    }[]
  } = {},
): ContractReport {
  const contracts = [
    ...(options.contracts ?? builtInContracts),
    ...(options.additionalContracts ?? []),
  ]
  const config = options.config ?? {}
  const derivationIssues = new Map<string, string[]>()
  const acknowledgementIssues = new Set<string>()
  for (const { status, missing, source, target, overlay } of options.derivations ?? []) {
    if (status === "current" || missing === "target") continue
    const issues = derivationIssues.get(target.variantId) ?? []
    derivationIssues.set(target.variantId, issues)
    if (overlay) {
      const { pending } = overlay
      const shown = pending.slice(0, 3).map((path) => canonicalJson(path))
      issues.push(
        `${pending.length} ${pending.length === 1 ? "field" : "fields"} of ${source.variantId} ` +
          `${pending.length === 1 ? "has" : "have"} no reviewed entry in ${overlay.source}: ` +
          `${shown.join(", ")}${pending.length > shown.length ? ` and ${pending.length - shown.length} more` : ""}. ` +
          "Add each field to $overlay with its from and value.",
      )
      continue
    }
    acknowledgementIssues.add(target.variantId)
    const issue =
      status === "missing"
        ? `Missing source edition ${source.variantId}.`
        : status === "stale"
          ? `${source.variantId} changed after this edition was last reviewed.`
          : status === "unverifiable"
            ? `Historical review of ${source.variantId} could not be verified in the current revision domain.`
            : `This edition has no review for ${source.variantId}.`
    issues.push(issue)
  }
  for (const target of acknowledgementIssues)
    derivationIssues
      .get(target)!
      .push("Compare the sources, verify the derived edition, and confirm a derivation plan.")
  const context = { derivationIssues }
  const known = new Set(contracts.map((contract) => contract.id))
  if (known.size !== contracts.length)
    throw new DocsError("DOCS_CONTRACT_CONFIG", "Documentation contracts require distinct IDs.")
  for (const [id, settings] of Object.entries(config)) {
    if (!known.has(id))
      throw new DocsError(
        "DOCS_CONTRACT_CONFIG",
        `Unknown documentation contract ${id}. Known: ${[...known].join(", ")}.`,
        { field: id },
      )
    for (const exception of settings.exceptions ?? [])
      if (!exception.reason?.trim())
        throw new DocsError(
          "DOCS_CONTRACT_CONFIG",
          `Exception for ${exception.entity} in ${id} needs a reason.`,
          { field: `${id}.exceptions` },
        )
  }

  const only = options.only
  const exceptionScope =
    only && new Set([...only].flatMap((variant) => [variant, variant.split("@")[0]!]))
  const findings: ContractFinding[] = []
  let checked = 0
  for (const contract of contracts) {
    const settings = config[contract.id] ?? {}
    if (settings.severity === "off") continue
    const severity = settings.severity ?? contract.severity
    const exceptions = settings.exceptions ?? []
    const waivedViolations = new Set<number>()
    if (
      contract.subject &&
      !view.entity(contract.subject) &&
      (!exceptionScope || exceptionScope.has(contract.subject))
    ) {
      checked++
      const exception = exceptions.findIndex((item) => item.entity === contract.subject)
      if (exception !== -1) waivedViolations.add(exception)
      findings.push({
        contract: contract.id,
        severity,
        entity: contract.subject,
        evidence: [],
        message: "Missing claim subject " + contract.subject + ".",
        ...(exception !== -1 && { waived: exceptions[exception]!.reason }),
      })
    }
    for (const entity of index.entities) {
      if (
        entity.type !== contract.appliesTo ||
        (contract.subject && entity.id !== contract.subject)
      )
        continue
      for (const variant of entity.variants) {
        const selected = !only || only.has(variant.variantId)
        const exception = exceptions.findIndex(
          (item) => item.entity === entity.id || item.entity === variant.variantId,
        )
        if (!selected && (exception === -1 || !exceptionScope?.has(exceptions[exception]!.entity)))
          continue
        if (selected) checked++
        const message = contract.check({ entity, variant }, view, context)
        if (!message) continue
        if (exception !== -1) waivedViolations.add(exception)
        if (selected)
          findings.push({
            contract: contract.id,
            severity,
            entity: variant.variantId,
            message,
            evidence: variant.provenance,
            ...(exception === -1 ? {} : { waived: exceptions[exception]!.reason }),
          })
      }
    }
    // A stale exception hides nothing today and could hide a future regression.
    for (const [position, exception] of exceptions.entries()) {
      if (
        (!exceptionScope || exceptionScope.has(exception.entity)) &&
        !waivedViolations.has(position)
      )
        findings.push({
          contract: contract.id,
          severity: "warning",
          entity: exception.entity,
          message: `The exception for ${exception.entity} waives nothing. Remove it.`,
          evidence: [],
        })
    }
  }
  const open = findings.filter((finding) => finding.waived === undefined)
  const summary = {
    errors: open.filter((finding) => finding.severity === "error").length,
    warnings: open.filter((finding) => finding.severity === "warning").length,
    waived: findings.length - open.length,
  }
  return {
    schemaVersion: 1,
    status: summary.errors ? "fail" : "pass",
    checked,
    summary,
    findings: findings.sort((left, right) =>
      left.contract < right.contract
        ? -1
        : left.contract > right.contract
          ? 1
          : left.entity < right.entity
            ? -1
            : left.entity > right.entity
              ? 1
              : 0,
    ),
  }
}

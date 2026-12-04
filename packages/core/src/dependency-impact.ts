import {
  canonicalJson,
  resolveContext,
  variantId,
  type Context,
  type Relation,
  type SemanticIndex,
} from "./semantic.js"

/** Collect published document editions reachable from changed facts and changed relation owners. */
export function collectDependants(
  index: SemanticIndex,
  changedVariants: ReadonlySet<string>,
  changedEdges: ReadonlySet<string>,
  documents: Map<string, Set<string>>,
) {
  if (!changedVariants.size && !changedEdges.size) return
  const derivations = new Map<string, string[]>()
  for (const edge of index.relations) {
    if (edge.type !== "derivesFrom") continue
    const source = variantId(edge.target, edge.targetContext)
    const targets = derivations.get(source) ?? []
    if (!targets.length) derivations.set(source, targets)
    targets.push(variantId(edge.source, edge.context))
  }
  for (const source of changedVariants) {
    if (!derivations.has(source)) continue
    const seen = new Set([source])
    const queue = [source]
    for (let index = 0; index < queue.length; index++)
      for (const target of derivations.get(queue[index]!) ?? []) {
        if (seen.has(target)) continue
        seen.add(target)
        queue.push(target)
        const causes = documents.get(target) ?? new Set()
        causes.add(source)
        documents.set(target, causes)
      }
  }
  const incoming = new Map<string, Relation[]>()
  const edges = index.relations.filter((edge) => changedEdges.has(edge.id))
  const entities = new Map(index.entities.map((entity) => [entity.id, entity]))
  const contexts = new Map<string, Context>()
  const seeds = index.entities.filter((entity) =>
    entity.variants.some((variant) => changedVariants.has(variant.variantId)),
  )
  for (const entity of index.entities)
    if (entity.type === "document") {
      for (const variant of entity.variants)
        contexts.set(canonicalJson(variant.context), variant.context)
    }
  for (const edge of index.relations) {
    if (
      !edge.propagatesImpact &&
      !["contains", "derivedFrom", "references", "requires"].includes(edge.type)
    )
      continue
    let list = incoming.get(edge.target)
    if (!list) incoming.set(edge.target, (list = []))
    list.push(edge)
  }
  for (const context of contexts.values()) {
    const matches = (edge: Relation) =>
      Object.entries(edge.context ?? {}).every(([key, value]) => context[key] === value)
    const resolved = new Map<string, string | undefined>()
    function selected(id: string) {
      if (!resolved.has(id)) {
        const result = resolveContext(entities.get(id)?.variants ?? [], context)
        resolved.set(id, result.status === "exact" ? result.value.variantId : undefined)
      }
      return resolved.get(id)
    }
    function walk(start: string, cause: string) {
      const seen = new Set([start])
      const queue = [start]
      for (let i = 0; i < queue.length; i++) {
        const id = queue[i]!
        const variant = selected(id)
        if (!variant) continue
        const entity = entities.get(id)!
        if (entity.type === "document" && variant !== cause && variant === variantId(id, context)) {
          let causes = documents.get(variant)
          if (!causes) documents.set(variant, (causes = new Set()))
          causes.add(cause)
        }
        for (const edge of incoming.get(id) ?? [])
          if (matches(edge) && !seen.has(edge.source)) {
            seen.add(edge.source)
            queue.push(edge.source)
          }
      }
    }
    for (const entity of seeds) {
      const variant = selected(entity.id)
      if (variant && changedVariants.has(variant)) walk(entity.id, variant)
    }
    for (const edge of edges) if (matches(edge)) walk(edge.source, edge.id)
  }
}

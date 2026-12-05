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
  const incoming = new Map<string, Relation[]>()
  const edges: Relation[] = []
  for (const edge of index.relations) {
    if (edge.type === "derivesFrom") {
      const source = variantId(edge.target, edge.targetContext)
      const targets = derivations.get(source) ?? []
      if (!targets.length) derivations.set(source, targets)
      targets.push(variantId(edge.source, edge.context))
    }
    if (changedEdges.has(edge.id)) edges.push(edge)
    if (
      edge.propagatesImpact ||
      ["contains", "derivedFrom", "references", "requires"].includes(edge.type)
    ) {
      let list = incoming.get(edge.target)
      if (!list) incoming.set(edge.target, (list = []))
      list.push(edge)
    }
  }
  function record(target: string, source: string) {
    let causes = documents.get(target)
    if (!causes) documents.set(target, (causes = new Set()))
    causes.add(source)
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
        record(target, source)
      }
  }
  const entities = new Map<string, SemanticIndex["entities"][number]>()
  const contexts = new Map<string, Context>()
  const seeds: SemanticIndex["entities"][number][] = []
  for (const entity of index.entities) {
    entities.set(entity.id, entity)
    if (entity.variants.some((variant) => changedVariants.has(variant.variantId)))
      seeds.push(entity)
    if (entity.type === "document")
      for (const variant of entity.variants)
        contexts.set(canonicalJson(variant.context), variant.context)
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
        if (entity.type === "document" && variant !== cause && variant === variantId(id, context))
          record(variant, cause)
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

import { defineSource } from "@docs-sdk-dev/core/sources"
import type { ReadSource } from "@docs-sdk-dev/core"
import { apiReference, extractOpenApi, openApiEntities } from "@docs-sdk-dev/openapi"

// The host chooses a lock name, the semantic scope, and the files the spec imports.
export function pinnedGitApi(options: {
  source: string
  scope: string
  entry: string
  dependencies?: readonly string[]
}) {
  const { source, scope, entry, dependencies = [] } = options
  const prefix = `content/sources/${source}/`
  const spec = prefix + entry
  const inputs = [spec, ...dependencies.map((path) => prefix + path)]
  const publisher = defineSource({
    sourceId: scope,
    implementationRevision: JSON.stringify([1, scope, inputs]),
    inputs,
    declaration: { outputs: ["facts", "relations"], entityTypes: ["api", "schema", "field"] },
    async load({ read }) {
      return { facts: openApiEntities(await extractOpenApi(read, spec), { scope }) }
    },
  })
  return {
    source: publisher,
    reference: (read: ReadSource) => apiReference({ id: scope, spec, scope }),
  }
}

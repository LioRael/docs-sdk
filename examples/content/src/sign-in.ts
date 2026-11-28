import { composeView, type BlockProjection, type JsonValue } from "@docs-sdk-dev/core/content"

const endpointId = (attrs: JsonValue) => attrs && typeof attrs === "object" && !Array.isArray(attrs) && typeof attrs.entity === "string" ? attrs.entity : undefined
const endpoint: BlockProjection = {
  schema: { version: 2, validate: attrs => !!endpointId(attrs),
    migrations: new Map([[1, (entity: JsonValue) => ({ entity })]]) },
  project(attrs, read, parameters = {}) {
    const id = endpointId(attrs)
    if (!id) throw new Error("An endpoint block requires an API entity ID.")
    const fact = read(id).data
    if (!fact || typeof fact !== "object" || !("method" in fact) || !("path" in fact)
      || typeof fact.method !== "string" || typeof fact.path !== "string") throw new Error(`Invalid endpoint ${id}`)
    return [{ type: "paragraph", children: [...(parameters.endpointLabel ? [{ type: "text" as const, value: String(parameters.endpointLabel) + " " }] : []), { type: "code", value: `${fact.method} ${fact.path}` }] }]
  },
}
export const extensions = new Map([["example.endpoint", endpoint]])
export const document = "article:sign-in"

export function signInView(reader: Parameters<typeof composeView>[1], placement: string, locale: string) {
  return composeView({ id: placement, document, context: { locale } }, reader, extensions)
}

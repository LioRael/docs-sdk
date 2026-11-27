import { createHash } from "node:crypto"
import { pathToFileURL } from "node:url"
import { buildSemanticIndex, type EntityInput } from "@docs-sdk-dev/core"
import { affectedViews, composeView, parseContentMarkdown, projectContent, type BlockProjection, type ContentTree } from "@docs-sdk-dev/core/content"
import { createSemanticReader } from "@docs-sdk-dev/core/reader"
import { apiEntities, extractOpenApi } from "@docs-sdk-dev/openapi"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const spec = JSON.stringify({ openapi: "3.1.0", info: { title: "Sessions", version: "1" },
  paths: { "/session": { post: { operationId: "signIn", responses: { "204": { description: "Signed in" } } } } } }, null, 2)

const endpoint: BlockProjection = {
  project(attrs, read) {
    if (typeof attrs !== "string") throw new Error("An endpoint block requires an API entity ID.")
    const fact = read(attrs).data
    if (!fact || typeof fact !== "object" || !("method" in fact) || !("path" in fact)
      || typeof fact.method !== "string" || typeof fact.path !== "string") throw new Error(`Invalid endpoint ${attrs}`)
    return [{ type: "paragraph", children: [{ type: "code", value: `${fact.method} ${fact.path}` }] }]
  },
}
export const extensions = new Map([["example.endpoint", endpoint]])
export const document = "article:sign-in"
export async function helpContributions(chinese: string) {
  const api = await extractOpenApi(async () => ({ text: spec, revision: digest(spec) }), "sessions.openapi.json")
  const entities: EntityInput[] = api.operations.flatMap(operation => apiEntities(api, operation, { scope: "sessions" }).entities)
  for (const [locale, text] of [["en", "Use your **account token**."], ["zh", chinese]] as const) {
    entities.push({ id: "fragment:authentication", type: "fragment", context: { locale },
      data: parseContentMarkdown(text).content, provenance: [{ source: `auth/${locale}.md`, revision: digest(text) }] })
  }
  const content: ContentTree = { schemaVersion: 1, blocks: [
    { type: "include", target: "fragment:authentication" },
    { type: "custom", name: "example.endpoint", attrs: "api:sessions/signIn" },
  ] }
  entities.push({ id: document, type: "article", data: content, provenance: [{ source: "help.json" }] })
  return entities
}

export function helpReader(entities: EntityInput[]) {
  const { index, diagnostics } = buildSemanticIndex([], { digest, entities })
  if (diagnostics.length) throw new Error(JSON.stringify(diagnostics))
  return createSemanticReader(index)
}

export async function helpExample() {
  const reader = helpReader(await helpContributions("使用**帐户令牌**登录。"))
  const views = ["guide", "help-panel"].flatMap(placement => ["en", "zh"].map(locale =>
    composeView({ id: `${placement}/${locale}`, document, context: { locale } }, reader, extensions)))
  const next = helpReader(await helpContributions("使用**新的帐户令牌**登录。"))
  return { views, outputs: views.map(result => projectContent(result.content)), affected: affectedViews(views, next) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { views, outputs, affected } = await helpExample()
  console.log(JSON.stringify({ guide: outputs[0]?.markdown, helpPanel: outputs[3]?.html, reads: views[3]?.dependencies, affected }, null, 2))
}

import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { pathToFileURL } from "node:url"
import { DocsError, buildSemanticIndex, type EntityInput, type ReadSource } from "@docs-sdk-dev/core"
import { parseContentJson, upgradeContentJson } from "@docs-sdk-dev/core/content-json"
import { affectedViews, composeView, parseContentMarkdown, projectContent, type BlockProjection, type JsonValue } from "@docs-sdk-dev/core/content"
import { createSemanticReader } from "@docs-sdk-dev/core/reader"
import { apiEntities, extractOpenApi } from "@docs-sdk-dev/openapi"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const readSource = async (path: string) => {
  const text = await readFile(new URL(`../${path}`, import.meta.url), "utf8")
  return { text, revision: digest(text) }
}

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
export async function helpContributions(chinesePreview?: string, read: ReadSource = readSource) {
  const api = await extractOpenApi(read, "content/sources/sessions.openapi.json")
  const entities: EntityInput[] = api.operations.flatMap(operation => apiEntities(api, operation, { scope: "sessions" }).entities)
  for (const locale of ["en", "zh"]) {
    const source = `content/sources/auth/${locale}.md`
    const text = locale === "zh" && chinesePreview !== undefined ? chinesePreview : (await read(source)).text
    entities.push({ id: "fragment:authentication", type: "fragment", context: { locale },
      data: parseContentMarkdown(text).content, provenance: [{ source, revision: digest(text) }] })
  }
  const { text, revision } = await read("content/sources/help.json")
  const { content } = parseContentJson(text, "content/sources/help.json")
  entities.push({ id: document, type: "article", data: content, provenance: [{ source: "content/sources/help.json", revision }] })
  return entities
}

export function helpReader(entities: readonly EntityInput[]) {
  const { index, diagnostics } = buildSemanticIndex([], { digest, entities })
  if (diagnostics[0]) throw new DocsError(diagnostics[0].code, diagnostics[0].message, { source: diagnostics[0].source })
  return createSemanticReader(index)
}

/** Review the source-preserving upgrade separately from rendering or saving the help document. */
export function reviewHelpUpgrade(source: string) {
  return upgradeContentJson(source, new Map([["example.endpoint", endpoint.schema!]]), "content/sources/help.json")
}

export async function helpExample() {
  const reader = helpReader(await helpContributions())
  const views = ["guide", "help-panel"].flatMap(placement => ["en", "zh"].map(locale =>
    composeView({ id: `${placement}/${locale}`, document, context: { locale }, arguments: { endpointLabel: placement === "help-panel" ? "API" : "" } }, reader, extensions)))
  const next = helpReader(await helpContributions("使用**新的帐户令牌**登录。"))
  const textOnly = projectContent(composeView({ id: "plain-help", document, context: { locale: "en" } }, reader).content)
  return { views, textOnly, outputs: views.map(result => projectContent(result.content)), affected: affectedViews(views, next) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--review-upgrade")) {
    process.stdout.write(reviewHelpUpgrade((await readSource("content/sources/help.json")).text).source)
  } else {
    const { views, textOnly, outputs, affected } = await helpExample()
    console.log(JSON.stringify({ guide: outputs[0]?.markdown, textOnly: { markdown: textOnly.markdown, losses: textOnly.losses }, helpPanel: outputs[3]?.html, reads: views[3]?.dependencies, affected }, null, 2))
  }
}

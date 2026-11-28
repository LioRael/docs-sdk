import { readFileSync } from "node:fs"
import type { JsonSchema, Operation } from "@docs-sdk-dev/core"
import { toolName } from "./mcp.js"
import { operations } from "./operations.js"

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }

function fields(schema: JsonSchema, prefix = ""): string[] {
  const required = new Set(schema.required ?? [])
  return Object.entries(schema.properties ?? {}).flatMap(([name, property]) => {
    const type = property.enum ? property.enum.map(value => JSON.stringify(value)).join(" | ")
      : Array.isArray(property.type) ? property.type.join(" | ") : property.type ?? "any"
    const line = `- \`${prefix}${name}\` (${type}${required.has(name) ? ", required" : ""})${property.description ? `: ${property.description}` : ""}`
    return [line, ...(property.type === "object" && property.properties ? fields(property, `${prefix}${name}.`) : [])]
  })
}

function reference(operation: Operation) {
  const input = fields(operation.input)
  return [
    `### ${operation.id} (MCP \`${toolName(operation.id)}\`)`, "",
    operation.summary, "",
    `Effect \`${operation.effect}\`; changes ${operation.changes.length ? operation.changes.map(state => `\`${state}\``).join(", ") : "nothing"}; `
      + `${operation.idempotent ? "safe to repeat" : "not safe to repeat"}; version ${operation.version}. Project code: ${operation.projectCode ?? "required"}.`, "",
    ...(operation.reads ? [`Reads: ${operation.reads.join(", ")}.`, ""] : []),
    ...(input.length ? ["Input:", "", ...input, ""] : ["Input: none.", ""]),
  ]
}

/**
 * The agent guide for this installed version, generated from the operation registry so it cannot describe tools
 * that do not exist. `packages/cli/llms.txt` is a copy that a test keeps identical.
 */
export function agentGuide() {
  return [
    `# Docs SDK agent guide (@docs-sdk-dev/cli ${version})`, "",
    "Docs SDK compiles a project's documentation into HTML, Markdown, a manifest and a semantic model of typed entities with "
      + "sources. Use these operations to answer from that model instead of guessing. Run them as `docs op <id> '<input-json>'`, "
      + "as `docs <command>`, or as MCP tools from `docs mcp`. Every result says where its facts come from.", "",
    "A Markdown-only Site needs only content/pages. Configure the complete Site with defineConfig from @docs-sdk-dev/site/config in docs.config.ts. "
      + "In an existing Solid host use createDocsRuntime, DocsProvider and useDocument from @docs-sdk-dev/framework-solid. "
      + "runtime.search reads the publication index. For context-specific semantic content use useComposedView from @docs-sdk-dev/framework-solid/composition.", "",
    "## Entity IDs and editions", "",
    "- `document:<scope>/<id>` is a page. `docs.read` takes it as `{ \"scope\": \"<scope>\", \"id\": \"<id>\" }`.",
    "- `section:<scope>/<id>#<section>` is a section of that page. Pass `<section>` to `docs.read`.",
    "- `component:<scope>/<id>`, `prop:<scope>/<id>#<name>`, `symbol:<file>#<export>` and `example:<file>` are facts extracted from source.",
    "- From OpenAPI: `api:<scope>/<operationId>` is an operation (method, path, parameters, request body, responses, examples, "
      + "`security`, `deprecated`); `schema:<scope>/<Name>` a schema it uses; `field:<scope>/<Name>#<field>` a field, where fields of inline "
      + "objects read `address.street` and of arrays of inline objects `links[].href`. Each cites the spec file and lines it is declared in, "
      + "which may be a shared file the spec refers to.",
    "- A context such as `{ \"version\": \"v1\", \"locale\": \"fr\" }` selects an edition. Pages and facts match only editions that agree "
      + "on every dimension they have; a miss reports `unsupported-context` with the editions that exist, never a different edition.", "",
    "## MCP resources", "",
    "`docs mcp` also lists every published edition as a read-only `text/markdown` resource, `docs://site/<markdown path>` "
      + "(for example `docs://site/content/guide/getting-started/index.md`), titled with its edition. Attach one to read a whole page; "
      + "use `docs.read` with `section` or `heading` when only part of it is needed. Each semantic subject also has an application/json resource at docs://semantic/<encoded subject> with its facts, sources and relations. The list is empty until the site is built.", "",
    "Append `?inventoryRevision=<sha256>` to a listed URI to verify the active publication against a digest retained from `docs verify`. The server checks the manifest and selected resource bytes before returning the attachment.", "",
    "## Workflows", "",
    "1. Answer a question: `docs.search` with the question and the reader's context, then `docs.read` or `semantic.trace` on a returned ID. "
      + "Ask in the language of the edition. A result's `route` names the heading the question matches (`subheading`) when one does; "
      + "cite that route, and pass its anchor as `heading` (with `section`) to `docs.read` to read only that part.",
    "2. Explain a fact: `semantic.trace` returns each fact the entity is built from with its data and source file, revision and lines.",
    "3. Before and after changing source: `docs.impact` lists the documents and sections a change affects, and `contracts.check` "
      + "with `{ \"changed\": true }` checks only those. A `conservative` impact means rebuild and check everything.",
    "4. Change shared section order: `template.inspect`, then `template.plan` with the returned snapshot, `template.preview` to page through all affected documents, `template.inputs` for captured input revisions, then `template.apply` with "
      + "the plan ID, then `docs.build`. Apply writes only the exact validated bytes and refuses if anything changed since the plan.",
    "5. Measure retrieval: `docs.eval` runs the project's question set; treat a drop in recall as a documentation gap first.",
    "6. Move or remove a page: `docs.impact` lists `removedRoutes` with their former public prefixes. For paths within the current mount, add publication-relative "
      + "`redirects` in `docs.config.ts` (legacy: the export in `content/project.ts`) (`{ from, to }`). If the mount changed, configure the former paths on the host. Run `docs.validate`. It fails with `DOCS_LINK_BROKEN` (file and line) "
      + "for any content link to a path that is neither a page nor a redirect, or to a `#fragment` the page lacks.",
    "7. Keep translations current: a finding from `translation-current` names the source edition that changed and the revision to set. "
      + "Compare the two editions with `docs.read`, update the translation, then set `translation.revision` to that value.", "",
    "## Permissions", "",
    "`read` operations never change sources or published output. `write` operations need explicit permission (`--allow read,write`). "
      + "`docs mcp` is read-only by default and offers only operations that change nothing. Every request to an operation that "
      + "changes state is recorded in `.docs-sdk/audit.jsonl`.", "",
    "## Operations", "",
    ...operations.flatMap(reference),
  ].join("\n").trimEnd() + "\n"
}

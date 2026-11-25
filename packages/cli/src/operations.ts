import { appendFile, mkdir, readFile, realpath } from "node:fs/promises"
import { resolve } from "node:path"
import { defineOperation, DocsError, executeOperation, type AuditRecord, type Context, type Identity, type JsonSchema,
  type Manifest, type OperationEffect, type OperationRequest } from "@docs-sdk-dev/core"
import { createReader, createSemanticLoader } from "@docs-sdk-dev/core/reader"
import { check } from "./check.js"
import { impact } from "./impact.js"
import { capture, digest, loadProject, project } from "./project.js"
import { apply, inspect, plan } from "./templates.js"
import { publish } from "./web.js"

export interface Host { root: string }

const none: JsonSchema = { type: "object", additionalProperties: false }
const text: JsonSchema = { type: "string", minLength: 1 }
const context: JsonSchema = { type: "object", additionalProperties: { type: "string" } }
const entityInput: JsonSchema = { type: "object", required: ["id"], additionalProperties: false,
  properties: { id: { ...text, description: "Entity ID, such as component:components/button." }, context } }

async function published(root: string) {
  const directory = await realpath(resolve(root, "dist/site")).catch(() => {
    throw new DocsError("DOCS_BUILD_MISSING", "Build the project before reading it.")
  })
  return { directory, manifest: JSON.parse(await readFile(resolve(directory, "manifest.json"), "utf8")) as Manifest }
}
async function semantic(root: string) {
  const { directory, manifest } = await published(root)
  if (manifest.semantic?.schemaVersion !== 2)
    throw new DocsError("DOCS_SEMANTIC_MISSING", "This build has no sharded semantic index. Rebuild with this version.")
  return createSemanticLoader(manifest.semantic, file => readFile(resolve(directory, file), "utf8"))
}

/** Every Docs SDK operation the Node host offers. The CLI, SDK callers and Agent tool adapters share this list. */
export const operations = [
  defineOperation({
    id: "docs.build", version: 1, summary: "Compile the project and publish HTML, Markdown, manifest and indexes atomically.",
    effect: "write", changes: ["output", "host-state"], idempotent: true, input: none,
    output: { type: "object", required: ["buildRevision", "documents", "directory"] },
    async run(_input: Record<string, never>, { root }: Host) {
      const snapshot = await capture(root)
      const definition = await loadProject(root, snapshot)
      return publish(root, snapshot, await project(snapshot, definition).compile(), { contracts: definition.contracts })
    },
  }),
  defineOperation({
    id: "docs.validate", version: 1, summary: "Compile the project without writing output.",
    effect: "read", changes: [], idempotent: true, input: none,
    output: { type: "object", required: ["valid", "documents"] },
    async run(_input: Record<string, never>, { root }: Host) {
      const snapshot = await capture(root)
      const documents = await project(snapshot, await loadProject(root, snapshot)).compile()
      return { valid: true, documents: documents.length }
    },
  }),
  defineOperation({
    id: "template.inspect", version: 1, summary: "Describe a template binding: sections, effective order, editable schema and consumers.",
    effect: "read", changes: [], idempotent: true,
    input: { type: "object", required: ["binding"], additionalProperties: false, properties: { binding: text } },
    output: { type: "object", required: ["schemaVersion", "binding", "snapshot", "template"] },
    run: ({ binding }: { binding: string }, { root }: Host) => inspect(root, binding),
  }),
  defineOperation({
    id: "template.plan", version: 1,
    summary: "Validate a section.move against every output and save the exact candidate. Requires the snapshot from inspect.",
    effect: "read", changes: ["host-state"], idempotent: true,
    input: { type: "object", required: ["schemaVersion", "binding", "expectedSnapshot", "operation"], additionalProperties: false,
      properties: { schemaVersion: { enum: [1] }, binding: text, expectedSnapshot: text, operation: {
        type: "object", required: ["type", "section", "before"], additionalProperties: false,
        properties: { type: { enum: ["section.move"] }, section: text, before: text } } } },
    output: { type: "object", required: ["status"], properties: { status: { enum: ["ready", "no_changes", "invalid", "incomplete"] } } },
    run: (input: Parameters<typeof plan>[1], { root }: Host) => plan(root, input),
  }),
  defineOperation({
    id: "template.apply", version: 1, summary: "Write a ready plan's candidate bytes if its inputs are unchanged. Does not rebuild.",
    effect: "write", changes: ["sources"], idempotent: true,
    input: { type: "object", required: ["planId"], additionalProperties: false,
      properties: { planId: { type: "string", pattern: "^[a-f0-9]{64}$" } } },
    output: { type: "object", required: ["status", "sourceApplied", "artifactsPublished"] },
    run: ({ planId }: { planId: string }, { root }: Host) => apply(root, planId),
  }),
  defineOperation({
    id: "docs.read", version: 1, summary: "Read the Markdown of an exact document edition, or one section of it. Null when absent.",
    effect: "read", changes: [], idempotent: true,
    input: { type: "object", required: ["identity"], additionalProperties: false, properties: {
      identity: { type: "object", required: ["scope", "id"], additionalProperties: false,
        description: "A document entity document:<scope>/<id> is read as { scope, id }. dimensions select the edition and must match it exactly.",
        properties: { scope: { ...text, description: "Path before the last slash, such as components." },
          id: { ...text, description: "Last path segment, such as disclosure." },
          dimensions: { ...context, description: "The edition, such as { \"locale\": \"fr\", \"version\": \"v1\" }. Omit for pages without editions." } } },
      section: { ...text, description: "Section ID, the part after # in section:<scope>/<id>#<section>, such as props." } } },
    output: { type: ["object", "null"], properties: { markdown: { type: "string" } } },
    async run({ identity, section }: { identity: Identity; section?: string }, { root }: Host) {
      const { directory, manifest } = await published(root)
      return createReader(manifest, file => readFile(resolve(directory, file), "utf8")).read(identity, section)
    },
  }),
  defineOperation({
    id: "semantic.entity", version: 1, summary: "Resolve an entity variant for a context and list its relations.",
    effect: "read", changes: [], idempotent: true, input: entityInput,
    output: { type: "object", required: ["id", "status"], properties: { status: { enum: ["found", "not-found"] } } },
    async run({ id, context = {} }: { id: string; context?: Context }, { root }: Host) {
      const reader = await semantic(root)
      const entity = await reader.entity(id)
      if (!entity) return { id, status: "not-found" as const }
      return { id, status: "found" as const, type: entity.type, resolution: await reader.resolve(id, context),
        relations: { out: await reader.relations(id, { context }), in: await reader.relations(id, { direction: "in", context }) } }
    },
  }),
  defineOperation({
    id: "semantic.trace", version: 1,
    summary: "Follow derivedFrom and contains from an entity to the facts it is built from. Each step has the entity's data and its source provenance (file, revision, lines).",
    effect: "read", changes: [], idempotent: true, input: entityInput,
    output: { type: "object", required: ["id", "status", "shardsRead"] },
    async run({ id, context = {} }: { id: string; context?: Context }, { root }: Host) {
      const reader = await semantic(root)
      return { id, ...await reader.trace(id, context), shardsRead: reader.loaded().length }
    },
  }),
  defineOperation({
    id: "docs.impact", version: 1, summary: "Explain which documents, sections and entities changed files affect since the last local build.",
    effect: "read", changes: [], idempotent: true, input: none,
    output: { type: "object", required: ["coverage", "recommendation", "changes", "documents", "entities"] },
    run: (_input: Record<string, never>, { root }: Host) => impact(root),
  }),
  defineOperation({
    id: "contracts.check", version: 1, summary: "Check documentation contracts, optionally only for what changed since the last build.",
    effect: "read", changes: [], idempotent: true,
    input: { type: "object", additionalProperties: false, properties: { changed: { type: "boolean" } } },
    output: { type: "object", required: ["status", "checked", "summary", "findings"] },
    run: ({ changed }: { changed?: boolean }, { root }: Host) => check(root, { changed }),
  }),
]

/** Append one line per state-changing operation. The log records what was requested and how it ended, not inputs. */
export async function audit(root: string, record: AuditRecord) {
  await mkdir(resolve(root, ".docs-sdk"), { recursive: true })
  await appendFile(resolve(root, ".docs-sdk/audit.jsonl"), JSON.stringify({ at: new Date().toISOString(), ...record }) + "\n")
}

export function execute(root: string, request: OperationRequest, allow: readonly OperationEffect[] = ["read", "write"]) {
  return executeOperation(operations, request, { host: { root }, allow, digest, onAudit: record => audit(root, record) })
}

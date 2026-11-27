import { mkdir, open, readFile, rename, rm, stat, writeFile } from "node:fs/promises"
import { resolve, dirname } from "node:path"
import { randomUUID } from "node:crypto"
import { DocsError, canonicalJson, type Document, resolveOrder, createCompiler } from "@docs-sdk-dev/core"
import { capture, digest, loadProject, project, projectPath } from "./project.js"
import { moveOrder, writeOrder } from "./move.js"
import { withWeb, writeOutputs } from "./web.js"

type Request = { schemaVersion: 1; binding: string; expectedSnapshot: string;
  operation: { type: "section.move"; section: string; before: string } }
type Plan = { binding: string; file: string; beforeRevision: string; afterRevision: string; snapshot: string; candidate: string; impact?: ImpactRow[] }
type ImpactRow = { key: string; identity: Document["identity"]; route: string; changed: boolean; reason: string; before: string[]; after: string[] }

export async function inspect(root: string, id: string) {
  const snapshot = await capture(root)
  const input = project(snapshot, await loadProject(root, snapshot))
  const { collection, file, ids, config } = await input.binding(id)
  const docs = (await input.compile()).filter(document => document.binding === id)
  const fragment = { oneOf: [
    { type: "object", required: ["file"], additionalProperties: false, properties: { file: { type: "string", minLength: 1 } } },
    { type: "object", required: ["markdown"], additionalProperties: false, properties: { markdown: { type: "string" }, source: { type: "string" } } },
  ] }
  const insert = { oneOf: [fragment, { type: "array", items: fragment }, { type: "null" }] }
  const patch = { type: "object", additionalProperties: false, properties: {
    before: insert, after: insert, replace: { oneOf: [fragment, { const: false }, { type: "null" }] },
    omit: { type: "boolean" }, title: { type: ["string", "null"] },
  } }
  return {
    schemaVersion: 1, binding: id, snapshot: snapshot.revision, template: {
      id: collection.template.id, contractVersion: 1, source: collection.template.source,
      definitionRevision: await input.templateRevision(collection.template), edit: "source-only",
      sections: collection.template.sections.map(({ id, title, required }) => ({ id, title, required: required ?? false })),
      defaultOrder: ids, targets: ["web", "markdown", "manifest"],
    }, editable: file ? { file, operations: ["section.move"], schema: {
      type: "object", additionalProperties: false, properties: {
        order: { type: "array", uniqueItems: true, items: { enum: ids } },
        sections: { type: "object", additionalProperties: false, properties: Object.fromEntries(ids.map(id => [id, patch])) },
      },
    } } : null, effectiveOrder: resolveOrder(ids, config.order ?? [], file ?? collection.template.source),
    config, consumers: docs.map(doc => ({ key: doc.key, identity: doc.identity, route: doc.route,
      mode: doc.mode, customOrder: doc.customOrder, omitted: doc.omitted,
      sections: doc.sections.map(section => ({ id: section.id, title: section.title,
        provenance: section.artifacts.flatMap(artifact => artifact.provenance) })) })),
  }
}

export async function plan(root: string, request: Request) {
  try {
    if (request?.schemaVersion !== 1 || typeof request.binding !== "string"
      || typeof request.expectedSnapshot !== "string" || request.operation?.type !== "section.move"
      || typeof request.operation.section !== "string" || typeof request.operation.before !== "string") {
      throw new DocsError("DOCS_TEMPLATE_INVALID_CONFIG", "Expected a version 1 section.move request.")
    }
    const snapshot = await capture(root)
    if (snapshot.revision !== request.expectedSnapshot) throw new DocsError("DOCS_PLAN_STALE", "Inspect the current project before planning.")
    const lockfile = snapshot.files.get("package-lock.json") ?? snapshot.files.get("bun.lock")
    if (!lockfile) throw new DocsError("DOCS_PLAN_INCOMPLETE", "Expected package-lock.json or bun.lock to validate the toolchain.")
    const definition = await loadProject(root, snapshot)
    const fragments: Parameters<typeof createCompiler>[1] = new Map()
    const input = project(snapshot, definition, undefined, fragments)
    const { file, ids, config } = await input.binding(request.binding)
    if (!file) throw new DocsError("DOCS_TEMPLATE_SOURCE_ONLY", "This template has no editable JSON binding.")
    await projectPath(root, file)
    const original = await input.read(file)
    const order = resolveOrder(ids, config.order ?? [], file)
    const next = moveOrder(ids, order, request.operation.section, request.operation.before, file)
    if (JSON.stringify(order) === JSON.stringify(next)) return { status: "no_changes" as const }
    const candidate = writeOrder(original.text, next)
    const before = await input.compile()
    const replacement = { file, text: candidate }
    const changedProvider = definition.providerReceipts?.some(receipt => receipt.inputs.some(input => input.source === file))
    const updatedDefinition = changedProvider ? await loadProject(root, snapshot, replacement) : definition
    const updated = project(snapshot, updatedDefinition, replacement, fragments)
    const after = await updated.compile()
    const shared = new Set([...input.bindingsForFile(file), ...updated.bindingsForFile(file)])
    const beforeByKey = new Map(before.map(document => [document.key, document]))
    const afterByKey = new Map(after.map(document => [document.key, document]))
    const impact: ImpactRow[] = []
    for (const key of new Set([...beforeByKey.keys(), ...afterByKey.keys()])) {
      const previous = beforeByKey.get(key), next = afterByKey.get(key)
      const document = next ?? previous!
      const changed = !previous || !next || canonicalJson(previous) !== canonicalJson(next)
      if (!changed && !(document.binding && shared.has(document.binding))) continue
      const beforeOrder = previous?.sections.map(section => section.id) ?? []
      const afterOrder = next?.sections.map(section => section.id) ?? []
      const reason = !previous ? "document-added" : !next ? "document-removed"
        : changed ? JSON.stringify(beforeOrder) !== JSON.stringify(afterOrder) ? "section-order" : "document-changed"
        : document.mode === "replacement" ? "whole-page-replacement" : document.customOrder ? "entry-order-override" : "same-output"
      impact.push({ key, identity: document.identity, route: document.route, changed, reason, before: beforeOrder, after: afterOrder })
    }
    await withWeb(root, snapshot, after, async web => {
      await writeOutputs(web.output, after, digest(candidate), web,
        { snapshot, entities: updatedDefinition.entities, providerReceipts: updatedDefinition.providerReceipts, providerAssets: updatedDefinition.providerAssets, contracts: definition.contracts, site: definition.site, redirects: definition.redirects, dimensions: definition.dimensions, editions: definition.editions })
    })
    if ((await capture(root)).revision !== snapshot.revision)
      throw new DocsError("DOCS_PLAN_STALE", "Sources changed during validation.")
    const payload: Plan = { binding: request.binding, file, beforeRevision: original.revision,
      afterRevision: digest(candidate), snapshot: snapshot.revision, candidate, impact }
    const serialized = JSON.stringify(payload)
    const id = digest(serialized)
    const directory = resolve(root, ".docs-sdk/plans")
    await mkdir(directory, { recursive: true })
    const saved = resolve(directory, id + ".json")
    const temporary = saved + "-" + randomUUID()
    await writeFile(temporary, serialized, { flag: "wx" })
    try { await rename(temporary, saved) } finally { await rm(temporary, { force: true }) }
    const counts = Object.fromEntries(["whole-page-replacement", "entry-order-override", "same-output"]
      .map(reason => [reason, impact.filter(document => document.reason === reason).length]))
    return {
      planId: id, status: "ready" as const,
      write: { file, beforeRevision: payload.beforeRevision, afterRevision: payload.afterRevision },
      preconditions: { readSetDigest: snapshot.revision, toolchainRevision: lockfile.revision },
      validation: { mode: "full", requiredTargets: ["web", "markdown", "manifest"], errors: 0 },
      impact: { coverage: "complete", considered: impact.length, changed: impact.filter(document => document.changed).length,
        unchanged: impact.filter(document => !document.changed).length, unchangedByReason: counts,
        preview: impact.slice(0, 25), omittedFromPreview: Math.max(0, impact.length - 25) },
      diff: { configuration: { before: config.order ?? null, after: next } },
    }
  } catch (error) {
    const diagnostic = error instanceof DocsError ? error.diagnostic()
      : { code: "DOCS_PLAN_INCOMPLETE", severity: "error", message: String(error) }
    return { status: error instanceof DocsError && error.code !== "DOCS_PLAN_INCOMPLETE" ? "invalid" : "incomplete",
      diagnostics: [diagnostic] }
  }
}

async function readPlan(root: string, id: string) {
  if (!/^[a-f0-9]{64}$/.test(id)) throw new DocsError("DOCS_PLAN_UNKNOWN", "Provide a valid plan ID.")
  const state = resolve(root, ".docs-sdk")
  let serialized: string
  try { serialized = await readFile(resolve(state, "plans", id + ".json"), "utf8") }
  catch { throw new DocsError("DOCS_PLAN_UNKNOWN", "Plan is unavailable. Run plan again.") }
  if (digest(serialized) !== id) throw new DocsError("DOCS_PLAN_UNKNOWN", "Plan digest does not match.")
  return JSON.parse(serialized) as Plan
}

export async function preview(root: string, id: string, offset = 0, limit = 25) {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new DocsError("DOCS_OPERATION_INPUT", "Expected a nonnegative offset and a limit from 1 to 100.")
  const { impact } = await readPlan(root, id)
  if (!impact) throw new DocsError("DOCS_PLAN_INCOMPLETE", "This older plan has no saved preview. Generate a new plan to review its impact.")
  const rows = impact.slice(offset, offset + limit)
  return { planId: id, total: impact.length, offset, rows, nextOffset: offset + rows.length < impact.length ? offset + rows.length : null }
}

export async function apply(root: string, id: string) {
  const saved = await readPlan(root, id)
  const state = resolve(root, ".docs-sdk")
  const lockPath = resolve(state, "template.lock")
  const lock = await open(lockPath, "wx").catch(error => {
    if (error.code === "EEXIST") throw new DocsError("DOCS_WRITE_CONFLICT", "Another template writer holds the project lock.")
    throw error
  })
  try {
    const snapshot = await capture(root)
    const current = snapshot.files.get(saved.file)
    const path = await projectPath(root, saved.file)
    if (current?.revision === saved.afterRevision) return { status: "already_current", sourceApplied: false, artifactsPublished: false }
    if (current?.revision !== saved.beforeRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "Target changed after planning.", { source: saved.file })
    if (snapshot.revision !== saved.snapshot)
      throw new DocsError("DOCS_PLAN_STALE", "Project inputs or membership changed after planning.")
    const { file } = await project(snapshot, await loadProject(root, snapshot)).binding(saved.binding)
    if (file !== saved.file || digest(saved.candidate) !== saved.afterRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "Plan target or candidate revision does not match.")
    const temporary = resolve(dirname(path), ".template-" + randomUUID())
    try {
      const fileHandle = await open(temporary, "wx", (await stat(path)).mode & 0o777)
      try {
        await fileHandle.writeFile(saved.candidate)
        await fileHandle.sync()
      } finally { await fileHandle.close() }
      if (digest(await readFile(path)) !== saved.beforeRevision)
        throw new DocsError("DOCS_WRITE_CONFLICT", "Target changed immediately before write.", { source: saved.file })
      await rename(temporary, path)
    } catch (error) {
      if (error instanceof DocsError) throw error
      throw new DocsError("DOCS_WRITE_FAILED", `Unable to confirm the source write: ${String(error)}`, { source: saved.file })
    } finally { await rm(temporary, { force: true }) }
    return { status: "applied", sourceApplied: true, artifactsPublished: false }
  } finally {
    await lock.close()
    await rm(lockPath, { force: true })
  }
}

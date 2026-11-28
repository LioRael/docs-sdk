import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { randomUUID } from "node:crypto"
import { DocsError, canonicalJson, type Document, resolveOrder, createCompiler } from "@docs-sdk-dev/core"
import { capture, digest, loadProject, project, projectPath, toolchainState, type Snapshot } from "./project.js"
import { replaceSource, withSourceLock } from "./source-write.js"
import { moveOrder, writeOrder } from "./move.js"
import { withWeb, writeOutputs } from "./web.js"

type Request = { schemaVersion: 1; binding: string; expectedSnapshot: string;
  operation: { type: "section.move"; section: string; before: string } }
type Plan = { binding: string; file: string; beforeRevision: string; afterRevision: string; snapshot: string; candidate: string; impact?: ImpactRow[];
  inputs?: { path: string; revision: string }[]; environmentRevision?: string }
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
    const { toolchain } = toolchainState(snapshot.files)
    if (!toolchain) throw new DocsError("DOCS_PLAN_INCOMPLETE", "Expected a Bun, npm, pnpm or Yarn lockfile to validate the toolchain.")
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
        { snapshot, relations: updatedDefinition.relations, entities: updatedDefinition.entities, providerReceipts: updatedDefinition.providerReceipts, providerAssets: updatedDefinition.providerAssets, contracts: updatedDefinition.contracts, contractRules: updatedDefinition.contractRules, site: definition.site, redirects: definition.redirects, dimensions: definition.dimensions, editions: definition.editions })
    }, definition.site?.theme)
    if ((await capture(root)).revision !== snapshot.revision)
      throw new DocsError("DOCS_PLAN_STALE", "Sources changed during validation.")
    const payload: Plan = { binding: request.binding, file, beforeRevision: original.revision,
      afterRevision: digest(candidate), snapshot: snapshot.revision, candidate, impact,
      inputs: Array.from(snapshot.files, ([path, file]) => ({ path, revision: file.revision })),
      ...(snapshot.environment && { environmentRevision: snapshot.environment.revision }) }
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
      preconditions: { readSetDigest: snapshot.revision, toolchainRevision: toolchain },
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

function checkPage(offset: number, limit: number) {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new DocsError("DOCS_OPERATION_INPUT", "Expected a nonnegative offset and a limit from 1 to 100.")
}

export async function preview(root: string, id: string, offset = 0, limit = 25) {
  checkPage(offset, limit)
  const { impact } = await readPlan(root, id)
  if (!impact) throw new DocsError("DOCS_PLAN_INCOMPLETE", "This older plan has no saved preview. Generate a new plan to review its impact.")
  return planPage(id, impact, offset, limit)
}

function planPage<T>(id: string, entries: T[], offset: number, limit: number) {
  const rows = entries.slice(offset, offset + limit)
  return { planId: id, total: entries.length, offset, rows, nextOffset: offset + rows.length < entries.length ? offset + rows.length : null }
}

export async function planInputs(root: string, id: string, offset = 0, limit = 25) {
  checkPage(offset, limit)
  const { inputs, snapshot, environmentRevision } = await readPlan(root, id)
  if (!inputs) throw new DocsError("DOCS_PLAN_INCOMPLETE", "This plan predates saved input revisions. Generate a new plan to inspect its inputs.")
  return { ...planPage(id, inputs, offset, limit), snapshot, ...(environmentRevision && { environmentRevision }) }
}

/** Explain one failing precondition from the same captured bytes apply checked. */
function stalePlan(saved: Plan, current: Snapshot) {
  const code = "DOCS_PLAN_STALE"
  if (saved.inputs) {
    for (const { path, revision } of saved.inputs) {
      const file = current.files.get(path)
      if (!file) return new DocsError(code, "A reviewed input is missing from the project snapshot. Inspect and plan again.", { source: path })
      if (file.revision !== revision) return new DocsError(code, "A reviewed input changed after planning. Inspect and plan again.", { source: path })
    }
    if (current.files.size > saved.inputs.length) {
      const reviewed = new Set(saved.inputs.map(input => input.path))
      for (const path of current.files.keys())
        if (!reviewed.has(path)) return new DocsError(code, "The project snapshot includes a new input. Inspect and plan again.", { source: path })
    }
    if (saved.environmentRevision !== current.environment?.revision)
      return new DocsError(code, "The declared environment changed after planning. Inspect and plan again.", { field: "environment" })
  }
  return new DocsError(code, "Project inputs or membership changed after planning. Inspect and plan again.")
}

export async function apply(root: string, id: string) {
  const saved = await readPlan(root, id)
  return withSourceLock(root, async () => {
    const snapshot = await capture(root)
    const current = snapshot.files.get(saved.file)
    if (!current) throw new DocsError("DOCS_WRITE_CONFLICT", "The target is missing from the project snapshot.", { source: saved.file })
    const path = await projectPath(root, saved.file)
    if (current.revision === saved.afterRevision) return { status: "already_current", sourceApplied: false, artifactsPublished: false }
    if (current.revision !== saved.beforeRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "Target changed after planning.", { source: saved.file })
    if (snapshot.revision !== saved.snapshot)
      throw stalePlan(saved, snapshot)
    const { file } = await project(snapshot, await loadProject(root, snapshot)).binding(saved.binding)
    if (file !== saved.file || digest(saved.candidate) !== saved.afterRevision)
      throw new DocsError("DOCS_WRITE_CONFLICT", "Plan target or candidate revision does not match.")
    await replaceSource(path, saved.file, saved.beforeRevision, saved.candidate)
    return { status: "applied", sourceApplied: true, artifactsPublished: false }
  })
}

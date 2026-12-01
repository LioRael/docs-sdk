import { readFile } from "node:fs/promises"
import { basename, join } from "node:path"
import { analyzeImpact, type ContractReport, type SourceIndex } from "@docs-sdk-dev/core/reader"
import { createSemanticLoader, documentEntityId, openPinnedReader, sectionEntityId, variantId } from "@docs-sdk-dev/reader"
import { createEvidenceReader } from "@docs-sdk-dev/reader/evidence"
import { digest } from "./project.js"
import { publicationRecord } from "./publications.js"

const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
const list = (rows: string[], empty: string) => rows.length ? "<ul>" + rows.map(row => "<li>" + escape(row) + "</li>").join("") + "</ul>" : "<p>" + empty + "</p>"

/** Dev requests only. All observations come from the directory captured when the request arrived. */
export async function inspectPage(root: string, directory: string, route: string) {
  const record = await publicationRecord(root, basename(directory))
  if (!record) return
  const published = await openPinnedReader(record.inventoryRevision, { sha256: digest, readBytes: path => readFile(join(directory, path)) })
  const { manifest } = published
  const resolved = published.reader.route(route)
  if (resolved.status !== "document" || !manifest.semantic) return
  const doc = resolved.document
  const entity = documentEntityId(doc.identity)
  const context = doc.identity.dimensions ?? {}
  const reader = createSemanticLoader(manifest.semantic, published.readText, { digest })
  const ids = [entity, ...doc.sections.map(section => sectionEntityId(doc.identity, section.id))]
  const variants = new Set(ids.map(id => variantId(id, context)))
  const provenance = [...doc.provenance, ...doc.sections.flatMap(section => section.provenance)]
  const sources = [...new Set(provenance.map(p => p.source))].sort()
  const references = (await Promise.all(ids.map(id => reader.relations(id, { context })))).flat()
    .filter(edge => edge.type !== "contains")
  const consumers = (await Promise.all(ids.map(id => reader.relations(id, { direction: "in", context })))).flat()
    .filter(edge => !ids.includes(edge.source))
  const evidence = createEvidenceReader(published, reader)
  const subjects = [{ entity, context }, ...references.map(edge => ({ entity: edge.target, context: edge.targetContext ?? context }))]
  const unique = new Map(subjects.map(subject => [variantId(subject.entity, subject.context), subject]))
  const checks = await Promise.all([...unique.values()].map(async subject => {
    const observed = await evidence(subject.entity, subject.context)
    if (observed.status !== "exact") return [subject.entity + " · " + observed.status]
    if (observed.checks.length) return observed.checks.map(check =>
      observed.variant + " · " + check.check + " · " + check.outcome + " · " + check.validator.id + "@" + check.validator.version)
    const origins = [...new Set(observed.sources.map(source => source.origin))]
    return [observed.variant + (origins.length ? " · " + origins.join(", ") : "") + " · no recorded verifier check"]
  }))
  const contracts: ContractReport | undefined = manifest.contracts && JSON.parse(await published.readText(manifest.contracts.path))
  const findings = contracts?.findings.filter(f => variants.has(f.entity))
  const index: SourceIndex | undefined = manifest.dependencies && JSON.parse(await published.readText(manifest.dependencies.path))
  const impact = index && await analyzeImpact({ changes: sources.map(path => ({ path, change: "modified" })), sources: index,
    roles: manifest.snapshot?.roles, semantic: reader })
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Inspect · ${escape(doc.title)}</title><style>
:root{color-scheme:light dark;font:1rem/1.55 system-ui}body{max-width:55rem;margin:auto;padding:2rem 1rem 4rem}h1{line-height:1.15}h2{margin-top:2rem;font-size:1.2rem}code,li{overflow-wrap:anywhere}li{margin:.35rem 0}small{display:block}a{color:LinkText}
</style></head><body><main><a href="${escape((manifest.basePath ?? "") + doc.route)}">Return to document</a>
<h1>${escape(doc.title)}</h1><code>${escape(variantId(entity, context))}</code><small>Publication ${record.inventoryRevision}</small>
<h2>Source locations</h2>${list([...new Set(provenance.map(p => p.source + (p.range ? ":" + p.range.start + "–" + p.range.end : "") + (p.evidence ? " · " + p.evidence : "")))], "No source recorded.")}
<h2>Dependencies</h2>${list(references.map(e => e.source + " → " + e.type + " → " + e.target), "No outgoing references recorded.")}
<h2>Used by</h2>${list(consumers.map(e => e.source + " → " + e.type + " → " + e.target), "No external uses in this publication.")}
<h2>Recorded evidence</h2>${list(checks.flat(), "No recorded facts.")}
<h2>Contract findings</h2>${list(findings?.map(f => f.contract + " · " + f.entity + " · " + f.message + (f.waived ? " (waived: " + f.waived + ")" : "")) ?? [], contracts ? "No reported findings for this page and its sections." : "No contract report available.")}
<h2>Impact of editing these sources</h2>${impact ? list(impact.documents.map(d => d.variant), "No document dependants recorded.") : "<p>No dependency index available.</p>"}
</main></body></html>`
}

import { record } from "@docs-sdk-dev/reader/content-schema"
import { projectReadingChoices } from "@docs-sdk-dev/reader"
import type { OgCacheObservation, PublishedMetadata } from "@docs-sdk-dev/node/internal/site-build"
import {
  documentationDiagnostics,
  projectionDiagnostic,
  sortDocumentationDiagnostics,
  type IslandResourceFile,
} from "@docs-sdk-dev/core"
import { readFile } from "node:fs/promises"
import { parse, type DefaultTreeAdapterTypes as Html } from "parse5"
import { basename, join } from "node:path"
import { analyzeImpact, type ContractReport, type SourceIndex } from "@docs-sdk-dev/core"
import {
  createSemanticLoader,
  documentEntityId,
  openPinnedReader,
  sharedPageContext,
  selectContextProjection,
  sectionEntityId,
  variantId,
} from "@docs-sdk-dev/reader"
import { createEvidenceReader } from "@docs-sdk-dev/reader/evidence"
import { digest } from "@docs-sdk-dev/node/internal/project"
import { publicationRecord } from "@docs-sdk-dev/node/internal/publication"

const escape = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
const list = (rows: string[], empty: string) =>
  rows.length
    ? "<ul>" + rows.map((row) => "<li>" + escape(row) + "</li>").join("") + "</ul>"
    : "<p>" + empty + "</p>"

async function inspectResources(
  directory: string,
  file: string,
  base: string,
  artifact: (path: string) => { bytes: number },
) {
  function size(href: string) {
    if (!href.startsWith(base + "/") || href.startsWith("//")) return
    try {
      const path = new URL(href, "http://localhost").pathname.slice(base.length + 1)
      return artifact(path).bytes
    } catch {
      // External and dev-only resources need not be in the verified publication.
    }
  }
  const text = await readFile(join(directory, file), "utf8").catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return ""
      throw error
    },
  )
  const html = parse(text)
  const attr = (node: Html.Element, name: string) =>
    node.attrs.find((attribute) => attribute.name === name)?.value
  const entries: Html.Element[] = []
  const headResources: { href: string; reason: string }[] = []
  const hints = new Set<string>()
  let serialized: string | undefined
  const bindings: string[] = []
  function visit(node: Html.ParentNode, instance = "Document") {
    for (const child of node.childNodes) {
      if (!("tagName" in child)) continue
      const owner = attr(child, "data-docs-instance") ?? instance
      const name = attr(child, "data-docs-component")
      const raw = attr(child, "data-docs-bindings")
      if (name && raw) {
        const entries: unknown = JSON.parse(raw)
        if (record(entries))
          for (const [prop, binding] of Object.entries(entries))
            if (record(binding) && typeof binding.key === "string")
              bindings.push(
                [
                  owner,
                  name + "." + prop,
                  (typeof binding.scope === "string" ? binding.scope : "context") +
                    "." +
                    binding.key,
                  binding.writable ? "read and write" : "read",
                ].join(" · "),
              )
      }
      if (
        attr(child, "data-docs-island") !== undefined ||
        attr(child, "data-docs-example") !== undefined
      )
        entries.push(child)
      if (child.tagName === "link") {
        const href = attr(child, "href")
        const feature = attr(child, "data-docs-page-style")
        if (href) {
          if (feature === "theme" || feature === "document-components")
            headResources.push({ href, reason: "Critical CSS for the shell and theme" })
          else if (feature) headResources.push({ href, reason: "Critical CSS for " + feature })
          else if (attr(child, "data-docs-native-style") !== undefined)
            headResources.push({ href, reason: "Critical CSS for the native view" })
          else if (attr(child, "data-docs-style") !== undefined)
            headResources.push({ href, reason: "Critical CSS for the shell and theme" })
          else if (attr(child, "data-docs-native-client") !== undefined)
            headResources.push({ href, reason: "Interactive native view entry" })
        }
      }
      if (attr(child, "data-docs-client") !== undefined && attr(child, "src"))
        headResources.push({ href: attr(child, "src")!, reason: "Site interaction bootstrap" })
      if (attr(child, "data-docs-mermaid") !== undefined && attr(child, "content"))
        headResources.push({
          href: attr(child, "content")!,
          reason: "Deferred Mermaid runtime near the viewport",
        })
      if (attr(child, "data-docs-island-hint") !== undefined)
        hints.add((attr(child, "href") ?? "").replace(/^\//, ""))
      if (attr(child, "data-docs-island-resources") !== undefined)
        serialized = child.childNodes.find(
          (node): node is Html.TextNode => node.nodeName === "#text",
        )?.value
      visit(child, owner)
    }
  }
  visit(html)
  const head = headResources.length
    ? "<h2>Page resources</h2>" +
      list(
        headResources.map(({ href, reason }) => {
          const bytes = size(href)
          return reason + " · " + href + (bytes === undefined ? "" : ` · ${bytes} B raw`)
        }),
        "",
      )
    : ""
  const bound = bindings.length
    ? "<h2>Document bindings</h2>" + list([...new Set(bindings)], "")
    : ""
  if (!entries.length) return head + bound
  const resources = serialized
    ? (JSON.parse(serialized) as {
        revision: string
        files: IslandResourceFile[]
        components: Record<string, number[]>
        examples: Record<string, number[]>
      })
    : undefined
  function files(indices: number[] | undefined) {
    if (!indices?.length || !resources) return "activation loads the module"
    return indices
      .map((index) => resources.files[index]!)
      .map(
        (file) =>
          file.kind +
          " " +
          file.href +
          (file.bytes === undefined ? "" : " (" + file.bytes + " B)") +
          (hints.has(file.href) ? " · head hint" : ""),
      )
      .join(" → ")
  }
  const rows = new Set<string>()
  for (const entry of entries) {
    const name = attr(entry, "data-docs-component") ?? attr(entry, "data-docs-example-name")
    const foreign = attr(entry, "data-docs-example-island")
    const source = attr(entry, "data-docs-example")
    const variants = attr(entry, "data-docs-example-variants")
    if (variants) {
      const items = JSON.parse(variants) as {
        context: Record<string, string>
        source: string
        island?: string
        preload?: string
        controls?: { source: string }
        resource?: { files?: { path: string; bytes: number }[] }
      }[]
      for (const item of items)
        rows.add(
          [
            name,
            item.source,
            item.preload ?? "auto (default)",
            Object.entries(item.context)
              .map(([key, value]) => key + "=" + value)
              .join(", "),
            item.resource?.files
              ?.map((file) => file.path + " (" + file.bytes + " B)")
              .join(" → ") ??
              files(
                item.island
                  ? resources?.components[item.island]
                  : resources?.examples[item.controls?.source ?? item.source],
              ),
          ]
            .filter(Boolean)
            .join(" · "),
        )
      continue
    }
    const graph = foreign
      ? resources?.components[foreign]
      : source
        ? resources?.examples[source]
        : name
          ? resources?.components[name]
          : undefined
    rows.add(
      [
        name,
        source,
        attr(entry, "data-docs-preload") ?? "auto (default)",
        attr(entry, "data-docs-activation") ?? (source ? undefined : "visible"),
        files(graph),
      ]
        .filter(Boolean)
        .join(" · "),
    )
  }
  return (
    head +
    bound +
    "<h2>Island resources</h2>" +
    (resources ? "<small>Resource revision " + escape(resources.revision) + "</small>" : "") +
    list([...rows], "No executable islands in the publication.")
  )
}

/** Dev requests only. All observations come from the directory captured when the request arrived. */
const ogStatus: Record<OgCacheObservation, string> = {
  disk: "Cache hit from disk",
  memory: "Cache hit from memory",
  generated: "Cache miss, image rendered",
  deferred: "Rendered on request",
  fallback: "Fallback image used",
  failed: "Image could not be rendered",
}

export async function inspectPage(
  root: string,
  directory: string,
  route: string,
  ogCache?: Readonly<Record<string, OgCacheObservation>>,
  selectHtml?: (route: string, params: URLSearchParams) => string | undefined,
) {
  const record = await publicationRecord(root, basename(directory))
  if (!record) return
  const published = await openPinnedReader(record.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(join(directory, path)),
  })
  const { manifest } = published
  if (!route.startsWith("/") || route.startsWith("//")) return
  const current = new URL(route, "http://localhost")
  const resolved = published.reader.route(current.pathname)
  if (resolved.status !== "document" || !manifest.semantic) return
  const { identity, route: documentRoute } = resolved.document
  const entity = documentEntityId(identity)
  const edition = identity.dimensions
  const requested = sharedPageContext(
    {},
    current.searchParams.get("pm"),
    current.searchParams,
    projectReadingChoices(manifest.dimensionDeclarations),
  )
  const inspection = published.reader.context(identity, { requested, edition })
  const doc = published.reader.projection(identity, requested)
  if (!doc) return
  const context = { ...requested, ...inspection.effective }
  const baseline = resolved.document.contextDefaults
  const selected = selectContextProjection(
    resolved.document.contextVariants ?? [],
    context,
    baseline,
  )
  const documentContext = { ...edition, ...(selected?.context ?? baseline) }
  const reader = createSemanticLoader(manifest.semantic, published.readText, { digest })
  const ids = [entity, ...doc.sections.map((section) => sectionEntityId(doc.identity, section.id))]
  const variants = new Set(ids.map((id) => variantId(id, documentContext)))
  const provenance = [...doc.provenance, ...doc.sections.flatMap((section) => section.provenance)]
  const references = (await Promise.all(ids.map((id) => reader.relations(id, { context }))))
    .flat()
    .filter((edge) => edge.type !== "contains")
  const consumers = (
    await Promise.all(ids.map((id) => reader.relations(id, { direction: "in", context })))
  )
    .flat()
    .filter((edge) => !ids.includes(edge.source))
  const evidence = createEvidenceReader(published, reader)
  const subjects = [
    ...ids.map((entity) => ({ entity, context })),
    ...references.map((edge) => ({ entity: edge.target, context: edge.targetContext ?? context })),
  ]
  const unique = new Map(
    subjects.map((subject) => [variantId(subject.entity, subject.context), subject]),
  )
  const checks = await Promise.all(
    [...unique.values()].map(async (subject) => {
      const observed = await evidence(subject.entity, subject.context)
      if (observed.status !== "exact") return [subject.entity + " · " + observed.status]
      provenance.push(...observed.sources)
      if (observed.checks.length)
        return observed.checks.map(
          (check) =>
            observed.variant +
            " · " +
            check.check +
            " · " +
            check.outcome +
            " · " +
            check.validator.id +
            "@" +
            check.validator.version,
        )
      const origins = [...new Set(observed.sources.map((source) => source.origin))]
      return [
        observed.variant +
          (origins.length ? " · " + origins.join(", ") : "") +
          " · no recorded verifier check",
      ]
    }),
  )
  const contracts: ContractReport | undefined =
    manifest.contracts &&
    (JSON.parse(await published.readText(manifest.contracts.path)) as ContractReport)
  const findings = contracts?.findings.filter((f) => variants.has(f.entity))
  const index: SourceIndex | undefined =
    manifest.dependencies &&
    (JSON.parse(await published.readText(manifest.dependencies.path)) as SourceIndex)
  const sources = [...new Set(provenance.map((p) => p.source))].sort()
  const diagnostics = sortDocumentationDiagnostics([
    ...documentationDiagnostics({ findings, sources: manifest.sources }).filter(
      (item) =>
        item.domain === "contract" ||
        (item.location?.source
          ? sources.includes(item.location.source)
          : item.related?.some((source) => sources.includes(source.source))),
    ),
    ...(doc.losses ?? []).map((loss) =>
      projectionDiagnostic(
        loss,
        doc.key,
        loss.section,
        edition,
        doc.sections.find((section) => section.id === loss.section)?.provenance,
      ),
    ),
  ])
  const publicationMetadata = await published
    .readText("metadata.json")
    .then((text) => (JSON.parse(text) as Record<string, PublishedMetadata>)[doc.key])
    .catch(() => undefined)
  const metadata = publicationMetadata?.metadata
  const previewImage = metadata?.openGraph?.image
  const observation = ogCache?.[doc.key]
  const image = publicationMetadata?.image
  const fallback = publicationMetadata?.imageFallback
  const imageDetails = [
    ...(image
      ? ["Template · " + image.template, "Renderer · " + image.renderer, "Image · " + image.path]
      : []),
    ...(observation ? [ogStatus[observation]] : []),
    ...(fallback ? ["Fallback · " + fallback] : []),
  ]
  const previewUrl = publicationMetadata?.image
    ? (manifest.basePath ?? "") + "/" + publicationMetadata.image.path
    : previewImage?.url
  const preview = previewUrl
    ? `<figure><img src="${escape(previewUrl)}" alt="${escape(previewImage?.alt ?? "")}" referrerpolicy="no-referrer"><figcaption>${escape(metadata?.openGraph?.title ?? doc.title)}</figcaption><a href="${escape(previewUrl)}">Open image</a></figure>`
    : "<p>No Open Graph image for this document.</p>"
  const impact =
    index &&
    (await analyzeImpact({
      changes: sources.map((path) => ({ path, change: "modified" })),
      sources: index,
      roles: manifest.snapshot?.roles,
      semantic: reader,
    }))
  const resources = await inspectResources(
    directory,
    selectHtml?.(documentRoute, current.searchParams) ?? documentRoute.slice(1) + "index.html",
    manifest.basePath ?? "",
    published.artifact,
  )
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Inspect · ${escape(doc.title)}</title><style>
:root{color-scheme:light dark;font:1rem/1.55 system-ui}body{max-width:55rem;margin:auto;padding:2rem 1rem 4rem}h1{line-height:1.15}h2{margin-top:2rem;font-size:1.2rem}code,li{overflow-wrap:anywhere}li{margin:.35rem 0}small{display:block}figure{margin:0;max-width:37rem}figure img{display:block;width:100%;height:auto}figcaption{font-weight:650;margin-block:.5rem}pre{overflow:auto}a{color:LinkText}
</style></head><body><main><a href="${escape((manifest.basePath ?? "") + doc.route + current.search)}">Return to document</a>
<h1>${escape(doc.title)}</h1><code>${escape(variantId(entity, documentContext))}</code><small>Publication ${record.inventoryRevision}</small>
${
  doc.origin
    ? "<h2>Authoring source</h2>" +
      list(
        [
          doc.origin.kind + " · " + (doc.origin.authored ?? doc.origin.source),
          "Generated by " + doc.origin.collection + " from " + doc.origin.source,
          "Upstream revision " + doc.origin.upstreamRevision,
        ],
        "",
      )
    : ""
}
<h2>Reading context</h2>${list(
    Object.entries(context).map(([key, value]) => key + " = " + value),
    "No dimensions selected.",
  )}
${
  inspection.definitions.length
    ? "<h2>Dimension definitions</h2>" +
      list(
        inspection.definitions.map(
          (axis) => axis.id + " · " + axis.values.join(", ") + " · " + axis.sources.join(", "),
        ),
        "",
      )
    : ""
}
${
  metadata && publicationMetadata
    ? `<h2>Metadata</h2>
<p>${escape(metadata.title)}</p>
${list(
  [
    ...(metadata.canonical ? ["Canonical · " + metadata.canonical] : []),
    metadata.robots.index ? "Indexable" : "Noindex",
    ...metadata.alternates.map(({ language, url }) => language + " · " + url),
    ...Object.entries(publicationMetadata.sources ?? {}).map(
      ([field, path]) => field + " · " + path,
    ),
  ],
  "Defaults from the published document.",
)}
<h3>Open Graph preview</h3>${preview}
${imageDetails.length ? list(imageDetails, "") : ""}
${list(publicationMetadata.diagnostics?.map(({ code, message }) => code + " · " + message) ?? [], "No metadata diagnostics.")}
<details><summary>Resolved metadata</summary><pre>${escape(JSON.stringify(metadata, undefined, 2))}</pre></details>`
    : ""
}
<h2>Source locations</h2>${list([...new Set(provenance.map((p) => p.source + (p.range ? ":" + p.range.start + "–" + p.range.end : "") + (p.evidence ? " · " + p.evidence : "")))].sort(), "No source recorded.")}
<h2>Dependencies</h2>${list(
    [...new Set(references.map((e) => e.source + " → " + e.type + " → " + e.target))],
    "No outgoing references recorded.",
  )}
<h2>Used by</h2>${list(
    [...new Set(consumers.map((e) => e.source + " → " + e.type + " → " + e.target))],
    "No external uses in this publication.",
  )}
${resources}
<h2>Recorded evidence</h2>${list(checks.flat(), "No recorded facts.")}
<h2>Diagnostics</h2>${list(
    diagnostics.map((f) =>
      [
        f.severity,
        f.code,
        f.location?.source && f.location.source + (f.location.line ? ":" + f.location.line : ""),
        f.message + (f.waived ? " (waived: " + f.waived + ")" : ""),
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    "No reported issues for this page and its sources.",
  )}
<h2>Impact of editing these sources</h2>${
    impact
      ? list(
          impact.documents.map((d) => d.variant),
          "No document dependants recorded.",
        )
      : "<p>No dependency index available.</p>"
  }
</main></body></html>`
}

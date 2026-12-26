import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import {
  commands,
  createMcpServer,
  createRemoteMcpServer,
  operations,
  utilityCommands,
} from "@docs-sdk-dev/cli"
import { markdownLinks, semanticComponents } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { auditReferenceCoverage } from "@docs-sdk-dev/core"
import {
  createDimensionInspector,
  createSemanticLoader,
  documentKey,
  type Manifest,
} from "@docs-sdk-dev/reader"
import {
  packageExportCoverage,
  resolvePackageEntries,
  type PackageEntry,
  type SdkExport,
} from "@docs-sdk-dev/typescript"
import { visitProductDocuments } from "@docs-sdk-dev/web/navigation"
import type { SearchIndex } from "@docs-sdk-dev/reader/search"
import ts from "typescript"
import { apiModuleOverrides } from "../apps/web/content/pages/reference/api-modules.js"
import { sdkMembers } from "../packages/typescript/src/sdk-members.js"
import matrix from "../tests/fixtures/official-documentation-capabilities.json" with { type: "json" }
import registry from "../tests/fixtures/official-documentation-registry.json" with { type: "json" }

const root = fileURLToPath(new URL("../", import.meta.url))
const output = resolve(root, process.argv[2] ?? "apps/web/dist/site")
const reportDirectory = resolve(root, process.argv[3] ?? ".docs-sdk/official-coverage")
const faults: string[] = []
const readText = (path: string) => readFile(join(output, path), "utf8")
const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const manifest = JSON.parse(await readText("manifest.json")) as Manifest
if (!manifest.semantic || !manifest.search)
  throw Error("Build the full official publication first.")
const semantic = createSemanticLoader(manifest.semantic, readText, { digest })
const published = new Map(manifest.documents.map((document) => [document.route, document]))
const publishedKeys = new Set(manifest.documents.map((document) => document.key))
const chineseEditions = manifest.documents.filter(
  ({ identity }) => identity.dimensions.locale === "zh-CN",
)
for (const { identity, route } of manifest.documents) {
  const locale = identity.dimensions.locale
  if (locale !== "en" && locale !== "zh-CN") {
    faults.push(`Official page has no explicit English or Simplified Chinese edition: ${route}`)
    continue
  }
  const counterpart = locale === "en" ? "zh-CN" : "en"
  const key = documentKey({
    ...identity,
    dimensions: { ...identity.dimensions, locale: counterpart },
  })
  if (!publishedKeys.has(key)) faults.push(`Missing ${counterpart} edition for ${route}`)
}
const llms = await readText("llms.txt")
const agentIndex = new Set([...llms.matchAll(/\]\(\/([^\s)]+)\)/g)].map((match) => match[1]))
const markdown = new Map<string, Promise<string>>()
const search = JSON.parse(await readText(manifest.search.path)) as SearchIndex
const searchRoutes = new Set(search.entries.map(({ route }) => route.split("#")[0]))
const memberships = new Map<string, Set<string>>()
visitProductDocuments(manifest.navigationViews ?? [], (product, key) => {
  const products = memberships.get(key) ?? new Set()
  products.add(product)
  memberships.set(key, products)
})
const defaultContext = createDimensionInspector(manifest)
const discovery = manifest.documents.map((document) => ({
  route: document.route,
  products: [...(memberships.get(document.key) ?? [])].sort(),
  search: searchRoutes.has(document.route),
  agent: agentIndex.has(document.markdown.replace(/^\//, "")),
  agentContextualVia: [] as string[],
  markdown: document.markdown,
  defaultContext:
    !document.availability ||
    Boolean(
      defaultContext.inspect(document.identity, { edition: document.identity.dimensions }).document,
    ),
}))
const discoveryByRoute = new Map(discovery.map((row) => [row.route, row]))
const contextualDocuments = manifest.documents.filter(({ route, availability }) => {
  const found = discoveryByRoute.get(route)!
  return availability && !found.defaultContext && !found.agent
})
if (contextualDocuments.length) {
  await Promise.all(
    manifest.documents.flatMap((source) => {
      if (!discoveryByRoute.get(source.route)!.agent) return []
      return (source.contextVariants ?? []).map(async (variant) => {
        const targets = contextualDocuments.filter((target) =>
          Object.entries(target.availability ?? {}).every(
            ([name, value]) => variant.context[name] === value,
          ),
        )
        if (!targets.length) return
        const links = new Set(
          markdownLinks(await readText(variant.markdown)).map(({ url }) => url.split(/[?#]/)[0]),
        )
        for (const target of targets)
          if (links.has(target.route))
            discoveryByRoute.get(target.route)!.agentContextualVia.push(variant.markdown)
      })
    }),
  )
  for (const { agentContextualVia } of discovery) agentContextualVia.sort()
}
const productPaths = {
  "get-started": "products/site",
  site: "products/site",
  framework: "products/framework",
  sdk: "products/sdk",
  agent: "products/sdk",
} as const
for (const doc of manifest.documents) {
  const scope = doc.identity.scope.split("/")[0] as keyof typeof productPaths
  const product = productPaths[scope]
  if (!product || doc.navigationHidden || doc.origin?.kind === "generated") continue
  const found = discoveryByRoute.get(doc.route)!
  if (!found.products.includes(product))
    faults.push(`No ${product} product placement: ${doc.route}`)
  if (!found.search) faults.push(`No search record for product page: ${doc.route}`)
  if (!found.agent && !found.agentContextualVia.length)
    faults.push(`No agent Markdown link for product page: ${doc.route}`)
}

function documentAt(url: string) {
  const [route, fragment] = url.split("#")
  const document = published.get(route ?? "")
  if (
    !document ||
    (fragment &&
      !document.sections.some(
        (section) =>
          section.id === fragment || section.headings?.some((heading) => heading.id === fragment),
      ))
  ) {
    faults.push(`Published document or anchor missing: ${url}`)
    return
  }
  if (!agentIndex.has(document.markdown.replace(/^\//, "")))
    faults.push(`Published page is absent from llms.txt: ${route}`)
  return document
}

function markdownFor(document: Manifest["documents"][number]) {
  let text = markdown.get(document.markdown)
  if (!text) {
    text = readText(document.markdown)
    markdown.set(document.markdown, text)
  }
  return text
}

type PackageManifest = {
  engines?: { node?: string }
  peerDependencies?: Record<string, string>
  peerDependenciesMeta?: Record<string, { optional?: boolean }>
  name: string
  version: string
  private?: boolean
  exports: Record<string, unknown>
  bin?: Readonly<Record<string, string>>
}
const workspace = (
  await Promise.all(
    (await readdir(join(root, "packages"), { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map(async ({ name }) => {
        const path = `packages/${name}/package.json`
        const manifest = JSON.parse(await readFile(join(root, path), "utf8")) as PackageManifest
        return { ...manifest, path }
      }),
  )
).filter((candidate) => !candidate.private)
const compiler: ts.CompilerOptions = {
  module: ts.ModuleKind.NodeNext,
  moduleResolution: ts.ModuleResolutionKind.NodeNext,
  skipLibCheck: true,
  types: [],
}
const entries: PackageEntry[] = []
const paths = workspace.flatMap((candidate) => {
  const internal = (entry: string) => entry.startsWith("./internal/")
  const publicTypes = Object.fromEntries(
    Object.entries(candidate.exports).filter(
      ([entry, target]) =>
        !internal(entry) &&
        target &&
        typeof target === "object" &&
        "types" in target &&
        typeof target.types === "string",
    ),
  )
  // Asset-only packages have no implied bare TypeScript import. Their exposed
  // assets are still checked against the written compatibility guide below.
  if (Object.keys(publicTypes).length) {
    const resolved = resolvePackageEntries(
      { name: candidate.name, exports: publicTypes },
      join(root, "scripts/__coverage_consumer__.mts"),
      compiler,
      ts.sys,
      ts.ModuleKind.ESNext,
    )
    entries.push(...resolved.entries)
    for (const finding of resolved.diagnostics)
      faults.push(
        `Cannot resolve public TypeScript entry: ${finding.specifier} (${finding.reason})`,
      )
  }
  return Object.entries(candidate.exports).map(([entry, target]) => ({
    specifier: entry === "." ? candidate.name : candidate.name + entry.slice(1),
    source: candidate.path,
    declared: target,
    lifecycle: internal(entry) ? "internal" : "public",
  }))
})

const program = ts.createProgram(
  entries.map(({ source }) => source),
  compiler,
)
const namedEntries: PackageEntry[] = []
for (const entry of entries) {
  const { specifier, source } = entry
  const file = program.getSourceFile(source)
  const ambient = file?.statements.filter(ts.isModuleDeclaration)
  if (
    !file?.isDeclarationFile ||
    ts.isExternalModule(file) ||
    !ambient?.length ||
    ambient.length !== file.statements.length
  ) {
    namedEntries.push(entry)
    continue
  }

  // The Vite client reference installs ambient declarations for virtual imports.
  // An ambient entry has documentation, but consumers cannot import names from it.
  const guide = documentAt("/framework/vite/")
  if (specifier !== "@docs-sdk-dev/vite/client" || !guide) {
    faults.push(`Public ambient entry needs a guide: ${specifier}`)
    continue
  }
  const text = await markdownFor(guide)
  for (const name of [specifier, ...ambient.map((statement) => statement.name.text)]) {
    if (!text.includes(name)) faults.push(`Public ambient declaration is undocumented: ${name}`)
  }
}
// The expected surface comes from the consumer's TypeScript program, not
// from the preset's discovered list. Keep checking every published declaration.
const historicalIds = new Map(
  Object.entries(apiModuleOverrides).flatMap(([specifier, options]) =>
    options && "id" in options ? [[specifier, options.id] as const] : [],
  ),
)
const topicIds = new Map(
  Object.entries(apiModuleOverrides).flatMap(([specifier, options]) =>
    options && "topics" in options
      ? [
          [
            specifier,
            new Map<string, string>(
              options.topics.flatMap((topic) =>
                topic.exports.map((name) => [name, topic.id] as const),
              ),
            ),
          ] as const,
        ]
      : [],
  ),
)
const { exported } = packageExportCoverage(program, namedEntries, [])
const moduleIds = new Map(
  exported.map(({ specifier }) => [
    specifier,
    {
      id:
        historicalIds.get(specifier) ??
        specifier.replace(/^@docs-sdk-dev\//, "").replaceAll("/", "-"),
    },
  ]),
)

const check = program.getTypeChecker()
const sourceOf = new Map(entries.map(({ specifier, source }) => [specifier, source]))
const modules = new Map<string, Map<string, string>>()
const htmlAnchors = new Map<string, Set<string>>()
const referencePages = new Map<string, { route: string; references: { object: string }[] }>()
const located: {
  specifier: string
  name: string
  url: string
  symbol: string
  signature: string
  members: NonNullable<SdkExport["members"]>
}[] = []
const registryPackages = new Map<
  string,
  {
    version: string | null
    entries: Readonly<Record<string, Readonly<Record<string, string | undefined>> | undefined>>
  }
>(registry.packages.map((value) => [value.name, value]))
const packageInfo = new Map(
  workspace.flatMap((pkg) =>
    Object.keys(pkg.exports).map(
      (entry) => [entry === "." ? pkg.name : pkg.name + entry.slice(1), pkg] as const,
    ),
  ),
)

const memberReferences = new Map<string, Map<string, Set<string>>>()
async function memberRows(document: Manifest["documents"][number]) {
  const saved = memberReferences.get(document.route)
  if (saved) return saved
  const byExport = new Map<string, Set<string>>()
  let rows: Set<string> | undefined
  let fence = ""
  let memberBlock = false
  for (const line of (await markdownFor(document)).split("\n")) {
    const marker = /^(`{3,})(.*)$/.exec(line)
    if (marker) {
      if (!fence) {
        fence = marker[1]!
        memberBlock = marker[2] === "text"
      } else if (marker[1]!.length >= fence.length && marker[2] === "") {
        fence = ""
        memberBlock = false
      }
      continue
    }
    if (fence) {
      if (memberBlock && line.includes("\t")) rows?.add(line.split("\t")[0]!)
      continue
    }
    const heading = /^### (.*?)(?: \[#[^\]]+\])?$/.exec(line)?.[1]
    if (heading) {
      rows = new Set()
      byExport.set(heading, rows)
    }
  }
  memberReferences.set(document.route, byExport)
  return byExport
}
for (const { specifier, name } of exported) {
  const configuration = moduleIds.get(specifier)
  if (!configuration) {
    faults.push(`Public export has no module reference: ${specifier}#${name}`)
    continue
  }
  const topic = topicIds.get(specifier)?.get(name)
  const documentId = topic ? configuration.id + "-" + topic : configuration.id
  const route = `/reference/api/${documentId}/`
  let headings = modules.get(route)
  if (!headings) {
    const document = documentAt(route)
    headings = new Map(
      document?.sections.flatMap(
        (section) => section.headings?.map((heading) => [heading.text, heading.id] as const) ?? [],
      ),
    )
    modules.set(route, headings)
    if (document) {
      const html = await readText(route.slice(1) + "index.html")
      htmlAnchors.set(
        route,
        new Set([...html.matchAll(/<h[1-6] id="([^"]+)"/g)].map((match) => match[1]!)),
      )
    }
    referencePages.set(route, { route, references: [] })
  }
  const heading = headings.get(name)
  if (!heading || !htmlAnchors.get(route)?.has(heading)) {
    faults.push(`Public export has no published declaration anchor: ${specifier}#${name}`)
    continue
  }
  if (topic)
    for (const locale of ["", "/zh-CN"]) {
      const legacy = published.get(locale + `/reference/api/${configuration.id}/`)
      const target = published.get(locale + route)
      const targetHeading = target?.sections
        .flatMap(({ headings }) => headings ?? [])
        .find(({ text }) => text === name)?.id
      const legacyHeading = legacy?.sections
        .flatMap(({ headings }) => headings ?? [])
        .find(({ text }) => text === name)?.id
      if (
        !legacy ||
        !targetHeading ||
        !legacyHeading ||
        !(await markdownFor(legacy)).includes(`(${locale}${route}#${targetHeading})`)
      )
        faults.push(
          `Legacy public declaration anchor does not link to the topic: ${locale} ${specifier}#${name}`,
        )
    }
  const symbol = `symbol:reference/${configuration.id}/${encodeURIComponent(name)}`
  const relations = await semantic.relations(symbol, { direction: "in", type: "derivedFrom" })
  if (
    !relations.some((relation) => relation.source === `section:reference/api/${documentId}#exports`)
  )
    faults.push(`Public declaration lacks provenance from its reference: ${symbol}`)
  else referencePages.get(route)!.references.push({ object: symbol })
  const resolution = await semantic.resolve(symbol)
  if (resolution.status !== "exact") {
    faults.push(`Public declaration fact missing: ${symbol}`)
    continue
  }
  const { declaration, members } = resolution.value.data as SdkExport
  if (!members) faults.push(`Public declaration has no member inventory: ${symbol}`)
  else if (members.length) {
    for (const pageRoute of [route, "/zh-CN" + route]) {
      const document = published.get(pageRoute)
      if (!document) continue
      const rows = (await memberRows(document)).get(name)
      for (const path of new Set(members.map(({ path }) => path)))
        if (!rows?.has(path))
          faults.push(`Public member missing from portable reference: ${pageRoute} ${name}.${path}`)
    }
  }
  located.push({
    specifier,
    name,
    url: `${route}#${heading}`,
    symbol,
    signature: digest(declaration),
    members: members ?? [],
  })
}

const semanticCoverage = await auditReferenceCoverage(
  semantic,
  located.map(({ symbol }) => symbol),
  referencePages.values(),
)
for (const row of semanticCoverage)
  if (row.status !== "documented") faults.push(`Unresolved public declaration fact: ${row.subject}`)

const indexDocument = documentAt("/reference/api/module-index/")
const indexMarkdown = indexDocument ? await markdownFor(indexDocument) : ""
for (const [specifier, { id }] of moduleIds) {
  const route = `/reference/api/${id}/`
  if (!documentAt(route)) faults.push(`Reference for missing public module: ${specifier}`)
  if (!indexMarkdown.includes(`(/reference/api/${id}/)`))
    faults.push(`Public module is missing from the module index: ${specifier}`)
}
const sourceVersion = new Map(workspace.map(({ name, version }) => [name, version]))
for (const packageName of sourceVersion.keys())
  if (!registryPackages.has(packageName)) faults.push(`No reviewed release status: ${packageName}`)

function publicMembers(type: ts.Type) {
  return [
    ...new Set(
      (type.isUnion() ? type.types : [type])
        .flatMap((member) => check.getPropertiesOfType(member))
        .map((member) => member.name)
        .filter((name) => !name.startsWith("__")),
    ),
  ].sort()
}

const declarationCoverage = located.map((item) => {
  const source = sourceOf.get(item.specifier)!
  const file = program.getSourceFile(source)!
  const module = check.getSymbolAtLocation(file)!
  const exported = check.getExportsOfModule(module).find((symbol) => symbol.name === item.name)!
  const original =
    exported.flags & ts.SymbolFlags.Alias ? check.getAliasedSymbol(exported) : exported
  const lifecycle = [...exported.getJsDocTags(check), ...original.getJsDocTags(check)].some(
    (tag) => tag.name === "deprecated",
  )
    ? "deprecated"
    : "public"
  const location = original.valueDeclaration ?? original.declarations?.[0]
  const entryPackage = packageInfo.get(item.specifier)!
  const released = registryPackages.get(entryPackage.name)!
  const releasedSignature = released?.entries[item.specifier]?.[item.name]
  const status = !releasedSignature
    ? "source-only-name"
    : releasedSignature === item.signature
      ? "released-declaration"
      : "changed-declaration"
  const type =
    original.flags & ts.SymbolFlags.TypeAlias || original.flags & ts.SymbolFlags.Interface
      ? check.getDeclaredTypeOfSymbol(original)
      : location
        ? check.getTypeOfSymbolAtLocation(original, location)
        : undefined
  const publishedMembers = new Set(item.members.map(({ path, kind }) => kind + " " + path))
  for (const { path, kind } of sdkMembers(check, original)) {
    if (!publishedMembers.has(kind + " " + path))
      faults.push(
        `Consumer member missing from declaration facts: ${item.specifier}#${item.name} ${kind} ${path}`,
      )
  }
  const ui = /^@docs-sdk-dev\/(react|solid|next|web)(?:\/|$)/.test(item.specifier)
  const component = ui && /^[A-Z]/.test(item.name) && Boolean(original.flags & ts.SymbolFlags.Value)
  const uiRole = component
    ? "component-or-primitive"
    : ui && /^(?:create|use).*(?:Behavior|Store|Binding)$/.test(item.name)
      ? "behavior-or-binding"
      : undefined
  const signatures = type?.getCallSignatures() ?? []
  const properties =
    type && /(?:Props|Options|Config|State|Snapshot|Action|Event)$/.test(item.name)
      ? publicMembers(type)
      : []
  const componentProps = component
    ? [
        ...new Set(
          signatures.flatMap((signature) => {
            const parameter = signature.getParameters()[0]
            return parameter ? publicMembers(check.getTypeOfSymbol(parameter)) : []
          }),
        ),
      ].sort()
    : []
  const behaviorMembers =
    uiRole === "behavior-or-binding"
      ? [
          ...new Set(signatures.flatMap((signature) => publicMembers(signature.getReturnType()))),
        ].sort()
      : []

  const provenance = location ? location.getSourceFile().fileName.replace(root, "") : undefined
  return {
    ...item,
    lifecycle,
    status,
    version: entryPackage.version,
    provenance,
    uiRole,
    properties,
    componentProps,
    behaviorMembers,
  }
})

const commandPage = documentAt("/reference/cli/commands/")
const commandBody = commandPage ? await markdownFor(commandPage) : ""
const commandAliases = documentAt("/reference/cli/#executable-entry-points")
const executableGuide = commandAliases ? await markdownFor(commandAliases) : ""
const stylePage = documentAt("/reference/compatibility/#stylesheets-and-assets")
const styleGuide = stylePage ? await markdownFor(stylePage) : ""
const typedSpecifiers = new Set(entries.map((entry) => entry.specifier))
const modulePaths = paths.map((entry) => {
  if (typedSpecifiers.has(entry.specifier) || entry.lifecycle === "internal") return entry
  const executable = entry.specifier === "@docs-sdk-dev/cli/command"
  const reference = executable
    ? "/reference/cli/#executable-entry-points"
    : "/reference/compatibility/#stylesheets-and-assets"
  const guide = executable ? executableGuide : styleGuide
  if (!guide.includes(`\`${entry.specifier}\``))
    faults.push(`Public asset or command entry has no written reference: ${entry.specifier}`)
  return { ...entry, reference }
})
const commandCoverage = [...utilityCommands, ...commands].map((entry) => {
  const spelling = ["docs", entry.name, entry.arguments]
    .filter(Boolean)
    .join(" ")
    .replaceAll("|", "\\|")
  if (!commandBody.includes(`\`${spelling}\``))
    faults.push(`Command argument form missing: ${spelling}`)
  return {
    name: entry.name,
    arguments: entry.arguments,
    flags: [...new Set(entry.arguments.match(/--[a-z][a-z-]*/g))],
    reference: "/reference/cli/commands/",
  }
})

const dispatcherReference = "/reference/cli/#dispatcher-options"
const dispatcherDocument = documentAt(dispatcherReference)
const dispatcherBody = dispatcherDocument ? await markdownFor(dispatcherDocument) : ""
const helpEvidence = await Promise.all(
  [[], ["context"], ["typegen"], ["mcp"]].map(async (args) => ({
    command: args[0] ?? "docs",
    text: (
      await promisify(execFile)(process.execPath, [
        join(root, "packages/cli/dist/cli.js"),
        ...args,
        "--help",
      ])
    ).stdout,
  })),
)
const dispatcherForms = [
  { command: "docs", syntax: "--root <dir>" },
  { command: "docs", syntax: "--json" },
  { command: "docs", syntax: "--format json|text", written: "--format json" },
  { command: "mcp", syntax: "--no-project-code" },
  { command: "context", syntax: "--gap-report" },
  { command: "typegen", syntax: "typegen [publication-dir [--pin <inventory-sha256>]]" },
].map((form) => {
  const help = helpEvidence.find((entry) => entry.command === form.command)
  if (!help?.text.includes(form.syntax))
    faults.push(`CLI dispatcher form absent from help: ${form.syntax}`)
  if (!dispatcherBody.includes(form.written ?? form.syntax))
    faults.push(`CLI dispatcher form absent from documentation: ${form.syntax}`)
  return { ...form, reference: dispatcherReference }
})

const catalog = documentAt("/reference/cli/operations/")
const catalogBody = catalog ? await markdownFor(catalog) : ""
for (const operation of operations)
  if (!catalogBody.includes(`\`${operation.id}\``))
    faults.push(`Operation absent from the local catalog: ${operation.id}`)
const mcp = {
  default: createMcpServer({ root, allow: ["read"] }).tools(),
  advanced: createMcpServer({ root, advanced: true, allow: ["read"] }).tools(),
  advancedWrite: createMcpServer({ root, advanced: true, allow: ["read", "write"] }).tools(),
  remote: await createRemoteMcpServer({
    url: "https://coverage.docs-sdk.dev/",
    async fetch(input) {
      const path = new URL(String(input)).pathname.slice(1)
      return new Response(await readFile(join(output, path)))
    },
  }).tools(),
}
const cliGuide = documentAt("/reference/cli/#integrate-with-another-tool")
const remoteGuide = cliGuide ? await markdownFor(cliGuide) : ""
for (const tool of mcp.remote)
  if (!remoteGuide.includes(`\`${tool.name}\``))
    faults.push(`Remote MCP tool absent from CLI guide: ${tool.name}`)

const declarationsByImport = new Map(
  declarationCoverage.map((declaration) => [
    declaration.specifier + "#" + declaration.name,
    declaration,
  ]),
)
const features = await Promise.all(
  matrix.features.map(async (feature) => {
    const guide = documentAt(feature.guide)
    if (guide && guide.origin?.kind === "generated")
      faults.push(`A generated page cannot satisfy writing coverage: ${feature.id}`)
    for (const evidence of feature.evidence)
      if (
        !(await access(join(root, evidence)).then(
          () => true,
          () => false,
        ))
      )
        faults.push(`Evidence file missing for ${feature.id}: ${evidence}`)
    const review = "review" in feature ? feature.review : undefined
    if (review && !feature.guide.includes("#"))
      faults.push(`Reviewed capability needs an exact guide section: ${feature.id}`)
    const imports = review?.exports.map((name) => {
      const declaration = declarationsByImport.get(name)
      if (!declaration) faults.push(`Unknown reviewed capability export for ${feature.id}: ${name}`)
      return {
        name,
        reference: declaration?.url,
        release: declaration?.status,
      }
    })
    return {
      ...feature,
      imports,
      coverage: !guide ? "missing" : review ? "explained" : "guide-present",
      discovery: guide && discoveryByRoute.get(guide.route),
    }
  }),
)
const featureIds = new Set(features.map(({ id }) => id))
if (featureIds.size !== features.length)
  faults.push("Duplicate feature IDs in the capability matrix.")
const skills = (await readdir(join(root, "skills"), { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
const skillsGuide = documentAt("/agent/skills/")
const migrationGuide = documentAt("/reference/migration/")
const skillsText = skillsGuide ? await markdownFor(skillsGuide) : ""
const migrationText = migrationGuide ? await markdownFor(migrationGuide) : ""
for (const skill of skills)
  if (!(skillsText.includes(skill) || migrationText.includes(skill)))
    faults.push(`Installed skill missing from the official manual: ${skill}`)

const configModule = moduleIds.get("@docs-sdk-dev/site/config")?.id
const configFact = await semantic.resolve(`symbol:reference/${configModule}/DocsConfig`)
const declaration =
  configFact.status === "exact" && (configFact.value.data as { declaration: string }).declaration
if (!declaration) throw Error("DocsConfig has no source declaration.")
const configSource = program.getSourceFile(sourceOf.get("@docs-sdk-dev/site/config")!)!
const configSymbol = check
  .getExportsOfModule(check.getSymbolAtLocation(configSource)!)
  .find(({ name }) => name === "DocsConfig")
if (!configSymbol) throw Error("Expected the public DocsConfig type.")
function optionPaths(type: ts.Type, parent = ""): string[] {
  return check.getPropertiesOfType(check.getNonNullableType(type)).flatMap((property) => {
    const path = parent + property.name
    const structural = property.declarations?.some(
      (node) => ts.isPropertySignature(node) && node.type && ts.isTypeLiteralNode(node.type),
    )
    return structural ? [path, ...optionPaths(check.getTypeOfSymbol(property), path + ".")] : [path]
  })
}
const documentedOptions = new Map(matrix.config.map((option) => [option.name, option]))
const configReference = "/reference/configuration/#project-settings"
const configPage = documentAt(configReference)
const configMarkdown = configPage ? await markdownFor(configPage) : ""
const optionLabels = new Set(
  [...configMarkdown.matchAll(/^\|\s*`([A-Za-z.]+)`\s*\|/gm)].map((match) => match[1]),
)
const publicOptions = optionPaths(check.getDeclaredTypeOfSymbol(configSymbol))
for (const name of publicOptions)
  if (!documentedOptions.has(name))
    faults.push(`DocsConfig option has no reviewed coverage row: ${name}`)
for (const option of matrix.config) {
  if (!publicOptions.includes(option.name))
    faults.push(`Stale DocsConfig coverage row: ${option.name}`)
  documentAt(option.guide)
  if (!optionLabels.has(option.name))
    faults.push(`DocsConfig option has no written reference: ${option.name}`)
}

const syntaxGuide = documentAt("/reference/syntax/#mdx")
const componentGuide = documentAt("/site/content-components/")
const syntax = syntaxGuide ? await markdownFor(syntaxGuide) : ""
const components = componentGuide ? await markdownFor(componentGuide) : ""
const mdx = [
  ...new Set([
    ...semanticComponents,
    "Tab",
    "CodeBlock",
    "CodeGroup",
    "Diff",
    "Math",
    "Mermaid",
    "Changelog",
    "PackageInstall",
    "Playground",
    "APIReference",
    "Value",
    "Reference",
    "Include",
  ]),
].map((name) => {
  const token = `\`${name}\``
  const guide = components.includes(token) ? "/site/content-components/" : "/reference/syntax/#mdx"
  if (!components.includes(token) && !syntax.includes(token))
    faults.push(`MDX tag has no written entry: ${name}`)
  return { name, guide }
})
const contentBuilders = Object.keys(content).map((name) => {
  if (!syntax.includes(`\`content.${name}\``))
    faults.push(`Content builder has no written entry: ${name}`)
  return {
    name,
    guide: "/reference/syntax/#semantic-typescript",
    reference: "/reference/api/core-content/#content",
  }
})

function discriminants(name: string) {
  const file = program.getSourceFile(sourceOf.get("@docs-sdk-dev/reader/content-schema")!)!
  const module = check.getSymbolAtLocation(file)!
  const symbol = check.getExportsOfModule(module).find((entry) => entry.name === name)!
  const type = check.getDeclaredTypeOfSymbol(symbol)
  const members = type.isUnion() ? type.types : [type]
  return [
    ...new Set(
      members.flatMap((member) => {
        const kind = check.getPropertyOfType(member, "type")
        const location = kind?.valueDeclaration ?? kind?.declarations?.[0]
        if (!kind || !location) return []
        const value = check.getTypeOfSymbolAtLocation(kind, location)
        return (value.isUnion() ? value.types : [value]).flatMap((literal) =>
          literal.isStringLiteral() ? [literal.value] : [],
        )
      }),
    ),
  ].sort()
}
const contentKinds = ["ContentBlock", "Inline"].map((name) => {
  const kinds = discriminants(name)
  if (!kinds.length) faults.push(`Cannot find discriminants for public content type: ${name}`)
  for (const kind of kinds)
    if (!syntax.includes(`\`${kind}\``)) faults.push(`Content type has no written entry: ${kind}`)
  return { name, kinds, guide: "/reference/syntax/#semantic-typescript" }
})

const catalogDocument = documentAt("/framework/components/catalog/")
const componentIndex = catalogDocument ? await markdownFor(catalogDocument) : ""
const uiComponents = await Promise.all(
  matrix.uiComponents.map(async (component) => {
    const document = documentAt(component.guide)
    const name = document?.title ?? component.guide
    if (!componentIndex.includes(`(${component.guide})`))
      faults.push(`Component missing from the Framework catalog: ${name}`)
    if (document && component.example) {
      const html = await readText(component.guide.slice(1) + "index.html")
      if (!html.includes(`data-docs-example-name="${component.example}"`))
        faults.push(`Component preview missing from the published page: ${name}`)
    }
    return { ...component, name }
  }),
)
for (const primitive of matrix.primitives) documentAt(primitive.guide)
const behaviors = new Map(matrix.behaviors.map((behavior) => [behavior.name, behavior.guide]))
for (const behavior of matrix.behaviors) documentAt(behavior.guide)
const exportedBehaviors = new Set(
  declarationCoverage
    .filter(({ uiRole }) => uiRole === "behavior-or-binding")
    .map(({ name }) => name),
)
for (const name of exportedBehaviors)
  if (!behaviors.has(name)) faults.push(`Public behavior or binding has no guide: ${name}`)

const diagnosticSources = new Map<string, { source: string; direct: boolean }[]>()
for (const path of ts.sys.readDirectory(
  join(root, "packages"),
  [".ts", ".tsx"],
  ["**/node_modules/**", "**/dist/**"],
  // Site raises some diagnostics from the runtime modules it ships in assets/.
  ["*/src/**/*", "*/assets/**/*"],
)) {
  const text = ts.sys.readFile(path)
  if (!text?.includes("DOCS_")) continue
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
  function visit(node: ts.Node) {
    if (
      ts.isStringLiteralLike(node) &&
      /^DOCS_[A-Z0-9]+(?:_[A-Z0-9]+)*$/.test(node.text) &&
      !node.text.startsWith("DOCS_SDK_") &&
      !ts.isLiteralTypeNode(node.parent)
    ) {
      const parent = node.parent
      const direct =
        (ts.isNewExpression(parent) &&
          parent.expression.getText(source) === "DocsError" &&
          parent.arguments?.[0] === node) ||
        (ts.isPropertyAssignment(parent) && parent.name.getText(source) === "code")
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source))
      const locations = diagnosticSources.get(node.text) ?? []
      locations.push({ source: `${path.slice(root.length)}:${line + 1}`, direct })
      diagnosticSources.set(node.text, locations)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
}

const diagnosticGuides = new Map<string, Record<string, string>>()
const searchTargets = new Set(search.entries.map(({ route }) => route))
for (const route of ["/reference/diagnostics/", "/zh-CN/reference/diagnostics/"]) {
  const page = documentAt(route)
  if (!page) continue
  if (!searchRoutes.has(route)) faults.push(`Diagnostic reference missing from search: ${route}`)
  const headings = new Map(
    page.sections.flatMap(
      (section) => section.headings?.map(({ id, text }) => [text, id] as const) ?? [],
    ),
  )
  const locale = page.identity.dimensions.locale!
  let anchor: string | undefined
  const seen = new Set<string>()
  for (const line of (await markdownFor(page)).split("\n")) {
    const heading = /^## ([^\n]+)$/.exec(line)
    if (heading) anchor = headings.get(heading[1]!.trim())
    const row = /^\|\s*`(DOCS_[A-Z0-9_]+)`\s*\|\s*([^|]+)\|\s*$/.exec(line)
    if (!row) continue
    const [, code, recovery] = row
    if (seen.has(code!)) faults.push(`Repeated ${locale} diagnostic reference row: ${code}`)
    seen.add(code!)
    if (!diagnosticSources.has(code!))
      faults.push(`Diagnostic reference row has no source: ${code}`)
    if (!anchor || !recovery!.trim())
      faults.push(`Diagnostic reference row lacks a documented category or recovery: ${code}`)
    const guides = diagnosticGuides.get(code!) ?? {}
    if (!anchor) continue
    const detail =
      route.replace("/diagnostics/", "/errors/") +
      anchor +
      "/#" +
      code!.toLowerCase().replaceAll("_", "-")
    documentAt(detail)
    if (!searchTargets.has(detail)) faults.push(`Diagnostic fix missing from search: ${detail}`)
    guides[locale] = detail
    diagnosticGuides.set(code!, guides)
  }
  for (const code of diagnosticSources.keys())
    if (!seen.has(code)) faults.push(`Missing ${locale} recovery for diagnostic: ${code}`)
}

const diagnosticCoverage = [...diagnosticSources]
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([code, locations]) => {
    const source = (locations.find(({ direct }) => direct) ?? locations[0]!).source
    return {
      code,
      source,
      sources: [...new Set(locations.map(({ source }) => source))],
      guide: diagnosticGuides.get(code)?.en,
      editions: diagnosticGuides.get(code),
    }
  })

const releaseGuides = [
  "release-behavior",
  "workbench",
  "webmcp",
  "internal-node-entrypoints",
].flatMap((anchor) =>
  ["", "/zh-CN"].map((locale) => `${locale}/reference/compatibility/#${anchor}`),
)
for (const guide of releaseGuides) documentAt(guide)

for (const locale of ["", "/zh-CN"]) {
  const route = `${locale}/reference/compatibility/`
  const guide = documentAt(route)
  if (!guide) continue
  // Markdown escapes the @ before an exact version to avoid email autolinks.
  const body = (await markdownFor(guide)).replaceAll("\\@", "@")
  const rows = body.split("\n").filter((line) => line.startsWith("|"))
  for (const label of ["CLI", "Site", "Solid", "React", "Next.js", "Astro", "Vite"]) {
    const name = "@docs-sdk-dev/" + label.toLowerCase().replace(".js", "")
    const pkg = workspace.find((candidate) => candidate.name === name)!
    const row = rows.find((line) => line.split("|")[1]?.includes(label))
    if (!pkg.engines?.node || !row?.includes(pkg.engines.node))
      faults.push(`Check the Node.js requirement for ${name} in ${route}.`)
    for (const [peer, range] of Object.entries(pkg.peerDependencies ?? {})) {
      if (pkg.peerDependenciesMeta?.[peer]?.optional) continue
      if (!row?.includes(`${peer}@${range}`))
        faults.push(`Missing ${peer}@${range} for ${name} in ${route}.`)
    }
    if (label === "CLI" && !body.includes(`CLI ${pkg.version}`))
      faults.push(`Check the CLI version in ${route}.`)
    if (
      label === "Solid" &&
      !body.includes(`@solidjs/web@${pkg.peerDependencies?.["@solidjs/web"]}`)
    )
      faults.push(`Check the Solid Web version in ${route}.`)
  }
}

type ReleaseBehavior = {
  releases: {
    version: string
    role: "historical" | "current"
    published: { name: string; version: string; integrity: string }[]
  }[]
  source: { packages: { name: string; version: string }[] }
}

let releaseBehavior: ReleaseBehavior | undefined
try {
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ["--import", "tsx", "scripts/check-registry-behavior.ts"],
    { cwd: root, timeout: 360_000 },
  )
  releaseBehavior = JSON.parse(stdout) as ReleaseBehavior
  for (const { version, role, published: packages } of releaseBehavior.releases) {
    for (const { name, integrity } of packages) {
      // The declaration snapshot records the current release. Historical baselines only pin their tarballs.
      if (
        (role === "current" && registryPackages.get(name)?.version !== version) ||
        !integrity.startsWith("sha512-")
      )
        faults.push(`Registry behavior evidence does not match the pinned package release: ${name}`)
    }
  }
  for (const { name, version } of releaseBehavior.source.packages)
    if (sourceVersion.get(name) !== version)
      faults.push(`Unexpected source distribution for ${name}@${version}.`)
} catch (error) {
  faults.push(
    `Release behavior comparison failed: ${error instanceof Error ? error.message : error}`,
  )
}

for (const review of matrix.coverageReviews) {
  documentAt(review.guide)
  for (const path of review.evidence)
    if (
      !(await access(join(root, path)).then(
        () => true,
        () => false,
      ))
    )
      faults.push(`Missing coverage review evidence for ${review.id}: ${path}`)
}

const report = {
  publication: manifest.buildRevision,
  chineseEditions: chineseEditions.length,
  versions: {
    source: Object.fromEntries(sourceVersion),
    registryChecked: registry.checked,
    registryRelease: registry.release,
    registry: registry.packages,
    behavior: { ...releaseBehavior, guides: releaseGuides },
  },
  packagePaths: modulePaths,
  packageBinaries: workspace.flatMap(({ name, bin }) =>
    Object.entries(bin ?? {}).map(([executable, target]) => {
      if (!executableGuide.includes(`\`${executable}\``))
        faults.push(`Package binary has no written reference: ${executable}`)
      return { name, executable, target, reference: "/reference/cli/#executable-entry-points" }
    }),
  ),
  declarations: declarationCoverage,
  commands: commandCoverage,
  dispatcherForms,
  operations: operations.map(
    ({ id, summary, effect, version, input, output, projectCode, changes }) => ({
      id,
      summary,
      effect,
      version,
      input,
      output,
      projectCode,
      changes,
    }),
  ),
  mcp,
  skills,
  discovery,
  config: matrix.config.map((option) => ({ ...option, reference: configReference })),
  mdx,
  contentBuilders,
  contentKinds,
  diagnostics: diagnosticCoverage,
  semanticCoverage,
  uiComponents,
  primitives: matrix.primitives,
  behaviors: matrix.behaviors,
  features,
  coverageReviews: matrix.coverageReviews,
  errors: faults,
}
await mkdir(reportDirectory, { recursive: true })
await writeFile(join(reportDirectory, "inventory.json"), JSON.stringify(report, null, 2) + "\n")
const summary = [
  `${chineseEditions.length}/${manifest.documents.length - chineseEditions.length} official documents with Simplified Chinese editions`,
  `${paths.length} package paths, ${entries.length} typed public modules, ${located.length}/${exported.length} declaration anchors with semantic checks`,
  `${declarationCoverage.reduce((count, { members }) => count + members.length, 0)} resolved public member and signature rows with bilingual portable references`,
  `${commands.length + utilityCommands.length} command forms and ${dispatcherForms.length} dispatcher checks, ${operations.length} operations, ${mcp.default.length} default MCP tools, ${mcp.remote.length} remote MCP tools, ${skills.length} skills`,
  `${uiComponents.length} component guides, ${uiComponents.filter((row) => row.example).length} expected published previews, ${matrix.primitives.length} primitive guides, ${matrix.behaviors.length} behavior locations`,
  `${diagnosticCoverage.length} diagnostic codes with localized recovery references`,
  `${publicOptions.length} DocsConfig fields, ${mdx.length} MDX tags, ${contentBuilders.length} Content API builders, ${features.length} feature guide locations`,
]
const reportMarkdown = [
  "# Official documentation coverage",
  "",
  `Publication revision \`${manifest.buildRevision}\``,
  "",
  ...summary.map((line) => "- " + line),
  "",
  "## Declaration versions",
  "",
  `Registry snapshot of the npm ${registry.release} release taken ${registry.checked}. Counts include aliases and re-exports at each import path.`,
  "",
  `| Same signature as npm ${registry.release} | Changed since ${registry.release} | Not in npm ${registry.release} |`,
  "| ---: | ---: | ---: |",
  "| " +
    ["released-declaration", "changed-declaration", "source-only-name"]
      .map((status) => declarationCoverage.filter((row) => row.status === status).length)
      .join(" | ") +
    " |",
  "",
  "## Capability matrix",
  "",
  "A guide-present row records a located guide. An explained row has a reviewed section and an example linked to its environment and verification sources. The gate checks these links against the publication. Test and consumer runs record execution and installed release results.",
  "",
  "| Area | Feature | Guide | Coverage | Environment and example | Verification sources |",
  "| --- | --- | --- | --- | --- | --- |",
  ...features.map(({ product, id, guide, evidence, coverage, ...row }) => {
    const review = "review" in row ? row.review : undefined
    const example = review ? review.environment + ". " + review.example : ""
    return `| ${product} | ${id} | [Open guide](https://docs-sdk.dev${guide}) | ${coverage} | ${example} | ${evidence.map((path) => `\`${path}\``).join(", ")} |`
  }),
  "",
  "## Coverage review evidence",
  "",
  ...matrix.coverageReviews.map(
    ({ scope, guide, check, evidence }) =>
      `- **${scope}.** ${check} [Guide](https://docs-sdk.dev${guide}). ${evidence.map((file) => "`" + file + "`").join(", ")}.`,
  ),
  "",
  ...(faults.length ? ["## Failed checks", "", ...faults.map((fault) => "- " + fault), ""] : []),
].join("\n")
await writeFile(join(reportDirectory, "report.md"), reportMarkdown + "\n")
console.log([...summary, `Report saved to ${reportDirectory}`].join("\n"))
if (faults.length) {
  console.error(faults.join("\n"))
  process.exitCode = 1
}

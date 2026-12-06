import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises"
import { basename, dirname, join, relative, resolve, sep } from "node:path"
import {
  canonicalJson,
  createManifest,
  documentEntityId,
  sectionEntityId,
  encodeSemanticShards,
  documentMarkdown,
  readPage,
  DocsError,
} from "@docs-sdk-dev/core"
import {
  decodeDocumentModule,
  documentComponentPath,
  validateDocumentExports,
  type DocumentExport,
  type DocumentModule,
  type ModuleImport,
} from "@docs-sdk-dev/reader/node"
import { editableMdxElements } from "@docs-sdk-dev/core/edit"
import { writeDocumentMarkdown } from "@docs-sdk-dev/node/internal/authoring"
import { sealArtifacts, verifyArtifacts } from "@docs-sdk-dev/node/internal/publication"
import {
  publishDimensionPlacements,
  publishDimensions,
} from "@docs-sdk-dev/node/internal/publication"
import { validateSemantics } from "./web.js"
import { captureExpected, digest, loadProject, project } from "@docs-sdk-dev/node/internal/project"
import {
  compileProjectNavigation,
  planPublicationAccess,
  publicPublicationAccess,
} from "@docs-sdk-dev/node/internal/publication"
import { createWebPublicationView } from "@docs-sdk-dev/node/internal/web-serving"

/** Produce a pure-data, immutable release for an installed software package, without invoking a Web adapter. */
export async function publishDocumentation(options: {
  root: string
  /** Parent of content-addressed releases, e.g. the sidecar's docs/ directory. */
  output: string
  expectedSnapshot?: string
  facts?: readonly import("@docs-sdk-dev/core").EntityInput[]
  adaptation?: DocumentModule["adaptation"]
  exports?: Record<string, DocumentExport>
  imports?: Record<string, ModuleImport>
}) {
  const root = resolve(options.root)
  const output = resolve(options.output)
  const inside = relative(root, output)
  if (
    inside === "" ||
    (!inside.startsWith(".." + sep) &&
      inside !== ".." &&
      !["dist", ".docs-sdk"].includes(inside.split(sep)[0]!))
  )
    throw new Error("Place releases in dist/, .docs-sdk/, or outside the source project.")
  const snapshot = await captureExpected(root, options.expectedSnapshot)
  const { name, version } = JSON.parse(snapshot.files.get("package.json")?.text ?? "{}")
  const projectDefinition = await loadProject(
    root,
    snapshot,
    undefined,
    options.exports === undefined,
  )
  const declaration = options.exports === undefined ? projectDefinition.module : options
  const module = decodeDocumentModule({
    schemaVersion: 1,
    software: { name, version },
    ...(options.adaptation && { adaptation: options.adaptation }),
    exports: declaration?.exports,
    imports: options.imports ?? declaration?.imports,
  })
  const model = project(snapshot, projectDefinition)
  let compiled = await model.compile()
  const inputs = options.facts?.length
    ? { ...projectDefinition, entities: [...(projectDefinition.entities ?? []), ...options.facts] }
    : projectDefinition
  let { index } = validateSemantics(compiled, { ...inputs, snapshot })
  const navigation =
    projectDefinition.derivedDimensionSources &&
    compileProjectNavigation(projectDefinition, compiled, index, snapshot)
  const access = planPublicationAccess(inputs, compiled, snapshot)
  if (access) {
    const view = publicPublicationAccess(access, compiled)
    const visible = createWebPublicationView(view, snapshot.revision).semantic
    const visibleDocuments = new Map(view.documents.map((document) => [document.key, document]))
    const visibleEntities = new Map(visible.entities.map((entity) => [entity.id, entity]))
    for (const [name, target] of Object.entries(module.exports)) {
      const protectedExport = () =>
        new DocsError(
          "DOCS_ACCESS_DELIVERY",
          "A software package export must be publicly readable in every included edition.",
          { field: name },
        )
      if ("entity" in target) {
        if (
          index.entities.find((entity) => entity.id === target.entity)?.variants.length !==
          visibleEntities.get(target.entity)?.variants.length
        )
          throw protectedExport()
        continue
      }
      for (const document of compiled.filter(
        (document) => documentEntityId(document.identity) === documentEntityId(target),
      )) {
        const candidate = visibleDocuments.get(document.key)
        if (!candidate) throw protectedExport()
        const sections =
          target.section === undefined
            ? document.sections
            : document.sections.filter((section) => section.id === target.section)
        if (
          sections.some(
            (section) =>
              candidate.sections.find((item) => item.id === section.id)?.artifacts.length !==
              section.artifacts.length,
          )
        )
          throw protectedExport()
      }
    }
    compiled = view.documents
    index = visible
  }
  const pages = new Map<string, Set<string | undefined>>()
  const entities = new Set<string>()
  for (const target of Object.values(module.exports)) {
    if ("entity" in target) {
      entities.add(target.entity)
      continue
    }
    const key = documentEntityId(target)
    const sections = pages.get(key) ?? new Set()
    sections.add(target.section)
    pages.set(key, sections)
  }
  const publishesFacts = entities.size > 0
  const documents = compiled.flatMap((document) => {
    const id = documentEntityId(document.identity)
    const requested = pages.get(id)
    if (!requested) return []
    const whole = requested.has(undefined)
    const sections = whole
      ? document.sections
      : document.sections.filter((section) => requested.has(section.id))
    if (publishesFacts) {
      if (whole) entities.add(id)
      for (const section of sections) entities.add(sectionEntityId(document.identity, section.id))
    }
    if (whole) return [document]
    // Only a section is public. Its enclosing page may contain private frontmatter, source paths and references.
    return [
      {
        key: document.key,
        route: document.route,
        identity: document.identity,
        mode: document.mode,
        ...(document.dimensionDeclarations && {
          dimensionDeclarations: document.dimensionDeclarations,
        }),
        title: document.identity.id,
        sections,
        omitted: [],
        provenance: sections.flatMap((section) => section.artifacts.flatMap((a) => a.provenance)),
      },
    ]
  })
  const exported = index.entities.filter((entity) => entities.has(entity.id))
  const found = new Set(exported.map((entity) => entity.id))
  for (const id of entities) if (!found.has(id)) throw new Error(`Missing public entity ${id}.`)
  const semantic = publishesFacts
    ? encodeSemanticShards(
        {
          schemaVersion: 1,
          entities: exported,
          relations: index.relations.filter(
            (edge) => entities.has(edge.source) && entities.has(edge.target),
          ),
        },
        { digest },
      )
    : undefined
  const examples = exported
    .filter((entity) => entity.type === "example")
    .flatMap((entity) => entity.variants)
  const receipts = !access
    ? projectDefinition.publishedSources?.filter(
        (receipt) =>
          receipt.reads.length > 0 &&
          examples.some(
            (example) =>
              example.provenance.some(
                (source) =>
                  receipt.adapter === "example-runtime:" + source.source &&
                  receipt.implementationRevision === "v1:" + source.revision,
              ) &&
              receipt.reads.every((input) =>
                example.provenance.some(
                  (source) => source.source === input.path && source.revision === input.revision,
                ),
              ),
          ),
      )
    : undefined
  const manifest = createManifest(documents, "")
  const publicScopes = new Set(documents.map((document) => document.identity.scope))
  const view = access && publicPublicationAccess(access, compiled)
  publishDimensions(manifest, {
    ...projectDefinition,
    editions: view ? view.editions : projectDefinition.editions,
    dimensionDeclarations: (view
      ? view.dimensionDeclarations
      : projectDefinition.dimensionDeclarations
    )?.filter(
      ({ owner }) =>
        owner.kind === "project" ||
        [...publicScopes].some(
          (scope) =>
            scope === owner.scope ||
            (owner.kind === "scope" && scope.startsWith(owner.scope + "/")),
        ),
    ),
  })
  publishDimensionPlacements(
    manifest,
    projectDefinition.derivedDimensionSources,
    view ? view.navigationViews : navigation,
  )
  if (receipts?.length) manifest.sources = receipts
  if (semantic) manifest.semantic = semantic.pointer
  const components = new Map<string, string>()
  for (const [name, target] of Object.entries(module.exports)) {
    if ("entity" in target || !target.component) continue
    if (access || (target.section !== undefined && target.section !== "body"))
      throw new DocsError(
        "DOCS_PACKAGE_INCLUDE",
        "Component exports require a public authored Markdown body.",
        { field: name },
      )
    for (const doc of documents.filter(
      ({ identity }) => documentEntityId(identity) === documentEntityId(target),
    )) {
      const source = target.component === true ? undefined : target.component.file
      const captured = source && snapshot.files.get(source)
      const page =
        source && captured
          ? readPage(
              doc.identity.scope + "/" + basename(source),
              captured.text,
              source,
              undefined,
              true,
            )
          : source
            ? undefined
            : model.pages.find((page) => page.file === doc.provenance[0]?.source)
      const entry = manifest.documents.find(({ key }) => key === doc.key)!
      if (
        !page ||
        page.parts ||
        page.content ||
        page.nativeView ||
        page.meta?.template ||
        page.access ||
        page.editionAccess ||
        page.sectionAccess ||
        page.inheritedAccess?.length ||
        doc.contextVariants?.length ||
        !page.file.endsWith(".mdx") ||
        page.text === undefined ||
        editableMdxElements(page.text, { allowCustomElements: true }).some(
          ({ component, attributes }) =>
            component === "Include" && !attributes.some(({ name }) => name === "package"),
        )
      )
        throw new DocsError(
          "DOCS_PACKAGE_INCLUDE",
          "Export a self-contained MDX body without local Includes or a native view.",
          { field: name },
        )
      const path = target.section
        ? entry.sections.find(({ id }) => id === target.section)?.markdown
        : entry.markdown
      if (!path)
        throw new DocsError("DOCS_PACKAGE_INCLUDE", "Missing component export body.", {
          field: name,
        })
      components.set(
        documentComponentPath(path, name),
        canonicalJson({
          markdown: page.text,
          source: page.file,
          ...(page.props && { props: page.props }),
          ...(page.state && { state: page.state }),
          ...(page.derivedState && { derivedState: page.derivedState }),
        }) + "\n",
      )
    }
  }
  const revision = digest(
    canonicalJson([
      module,
      manifest,
      ...(components.size ? [[...components].sort()] : []),
      documents.map((document) => {
        const baseline = digest(documentMarkdown(document))
        return document.contextVariants?.length
          ? [
              baseline,
              ...document.contextVariants.map((item) => digest(documentMarkdown(item.document))),
            ]
          : baseline
      }),
    ]),
  )
  manifest.buildRevision = revision
  validateDocumentExports(module, manifest)
  await mkdir(output, { recursive: true })
  const stage = await mkdtemp(join(output, ".publish-"))
  try {
    const write = async (path: string, text: string) => {
      const filename = resolve(stage, path)
      if (!filename.startsWith(stage + sep)) throw new Error("Invalid publication path.")
      await mkdir(dirname(filename), { recursive: true })
      await writeFile(filename, text, { flag: "wx" })
    }
    for (const [i, doc] of documents.entries()) {
      const entry = manifest.documents[i]!
      await writeDocumentMarkdown(entry, doc, write)
    }
    for (const [path, body] of components) await write(path, body)
    for (const shard of semantic?.files ?? []) await write(shard.path, shard.text)
    await write("module.json", canonicalJson(module) + "\n")
    await write("manifest.json", canonicalJson(manifest) + "\n")
    const { revision: inventoryRevision } = await sealArtifacts(stage, revision)
    const directory = join(output, inventoryRevision)
    try {
      await rename(stage, directory)
    } catch (error) {
      if (!["EEXIST", "ENOTEMPTY"].includes((error as NodeJS.ErrnoException).code ?? ""))
        throw error
      await verifyArtifacts(directory, inventoryRevision)
    }
    return { directory, software: module.software, inventoryRevision, buildRevision: revision }
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
}

export { adaptDependencyDocs, type DependencySource } from "./dependency-adapter.js"

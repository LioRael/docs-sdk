import { lstat, realpath } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { canonicalJson, DocsError, nav, type NavigationDefinition } from "@docs-sdk-dev/core"
import {
  automaticSidebar,
  createDirectoryNavigation,
  localizedTitles,
  type Manifest,
  type NavigationPlacement,
} from "@docs-sdk-dev/reader"
import { digest } from "./digest.js"
import { newDocument } from "./new-document.js"
import { writeRefactor } from "./refactor-write.js"
import { compileProjectNavigation } from "./access-publication.js"
import { prepareProjectAnalysis } from "./project-analysis.js"
import {
  captureExpected,
  loadProject,
  pagesDirectory,
  projectPath,
  replaceSnapshotInput,
} from "./project.js"
import { createSource, replaceSource, withSourceLock } from "./source-write.js"
import { validateSemantics } from "./web.js"

type Row = { key: string; depth: number; title: string; document?: string; route?: string }
const remainderID = "sidebar-unorganized"
const documentKey = ({ scope, id }: { scope: string; id: string }) =>
  [scope, id].filter(Boolean).join("/")
const invalidNavigation = () =>
  new DocsError(
    "DOCS_SIDEBAR_AUTHORED",
    "This sidebar uses authored navigation. Edit its navigation source to preserve its rules.",
  )

async function sidebarSource(root: string, manifest: Manifest, revision?: string) {
  const snapshot = await captureExpected(root, revision)
  const { documents } = manifest
  const directory = documents.every(({ provenance, origin }) =>
    (
      origin?.authored ??
      provenance.find(({ layer, source }) => layer === "entry" && source.startsWith("content/"))
        ?.source
    )?.startsWith(pagesDirectory + "/"),
  )
    ? pagesDirectory
    : "content"
  const file = directory + "/navigation.json"
  const original = snapshot.files.get(file)
  const definition = await loadProject(root, snapshot, undefined, false, { declarationsOnly: true })
  const navigation = definition.site?.navigation
  const configured = navigation?.views?.sidebar
  const unconfigured =
    !configured ||
    (Array.isArray(configured) &&
      configured.every(
        (node: NavigationDefinition) =>
          node.kind === "directory" &&
          Object.keys(node).every((key) => key === "kind" || key === "path"),
      ))
  if (
    documents.some(
      (page) => Object.keys(page.identity.dimensions).length || page.availability || page.when,
    ) ||
    manifest.navigationViews?.some(({ name }) => name === "products") ||
    navigation?.folderViews?.length ||
    definition.navigationLayers?.some((layer) => layer.file !== file) ||
    documents.some(({ presentation }) => presentation?.sidebar !== undefined && !original) ||
    definition.registry?.ordered.some((extension) => extension.navigation?.transform) ||
    (!original && !unconfigured)
  )
    throw invalidNavigation()

  const byKey = new Map(documents.map((page) => [page.key, page]))
  const byIdentity = new Map(documents.map((page) => [documentKey(page.identity), page]))
  let rows: Row[] = []
  let excluded = new Set<string>()
  if (original) {
    if (original.git) throw invalidNavigation()
    const decoded: unknown = JSON.parse(original.text)
    if (!Array.isArray(decoded) || !decoded.every(isObject)) throw invalidNavigation()
    const rest = decoded.at(-1)
    if (
      !rest ||
      rest.kind !== "directory" ||
      rest.id !== remainderID ||
      !Array.isArray(rest.exclude)
    )
      throw invalidNavigation()
    excluded = new Set(rest.exclude.filter((key): key is string => typeof key === "string"))
    function read(nodes: readonly Record<string, unknown>[], depth: number) {
      for (const node of nodes) {
        if (typeof node.id !== "string") throw invalidNavigation()
        if (
          node.kind === "group" &&
          typeof node.label === "string" &&
          Array.isArray(node.children) &&
          node.children.every(isObject)
        ) {
          rows.push({ key: node.id, depth, title: node.label })
          read(node.children, depth + 1)
        } else if (
          node.kind === "document" &&
          isObject(node.ref) &&
          typeof node.ref.scope === "string" &&
          typeof node.ref.id === "string"
        ) {
          const document = documentKey({ scope: node.ref.scope, id: node.ref.id })
          const page = byIdentity.get(document)
          if (page && !page.navigationHidden)
            rows.push({
              key: node.id,
              depth,
              title: page.title,
              document,
              route: (manifest.basePath ?? "") + page.route,
            })
        } else throw invalidNavigation()
      }
    }
    read(decoded.slice(0, -1), 0)
    const available = documents.filter(
      (page) => !page.navigationHidden && !excluded.has(documentKey(page.identity)),
    )
    rows.push(
      ...available.map((page) => ({
        key: "page-" + documentKey(page.identity),
        depth: 0,
        title: page.title,
        document: documentKey(page.identity),
        route: (manifest.basePath ?? "") + page.route,
      })),
    )
  } else if (documents[0]) {
    const view =
      manifest.navigationViews?.find(({ name }) => name === "sidebar") ??
      automaticSidebar(
        createDirectoryNavigation(documents).for(
          documents[0],
          localizedTitles(manifest.navigationTitles, undefined),
        ).sections,
        {},
        new Map(documents.map((page) => [page.route, page])),
      )
    function read(nodes: readonly NavigationPlacement[], depth: number) {
      for (const node of nodes) {
        if (node.children) {
          rows.push({ key: "group-" + node.id, depth, title: node.title })
          read(node.children, depth + 1)
        } else {
          const page = node.document && byKey.get(node.document)
          if (!page) throw invalidNavigation()
          rows.push({
            key: "page-" + documentKey(page.identity),
            depth,
            title: page.title,
            document: documentKey(page.identity),
            route: (manifest.basePath ?? "") + page.route,
          })
        }
      }
    }
    read(view.nodes, 0)
    // Preserve pages the original sidebar omitted when enabling its remainder.
    excluded = new Set(documents.map((page) => documentKey(page.identity)))
  }
  return { snapshot, file, original, rows, excluded, byIdentity }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}

function sidebarCandidate(
  state: Awaited<ReturnType<typeof sidebarSource>>,
  rows: readonly Record<string, unknown>[],
  basePath = "",
  newPage?: { identity: { scope: string; id: string }; title: string; route: string },
) {
  const seen = new Set<string>()
  const placed = new Set<string>()
  const resultRows: Row[] = []
  const allowed = new Set(state.rows.flatMap(({ document }) => (document ? [document] : [])))
  if (newPage) allowed.add(documentKey(newPage.identity))
  const roots: NavigationDefinition[] = []
  const levels = [roots]
  for (const { key, depth, title, document } of rows) {
    if (
      typeof key !== "string" ||
      !key ||
      key.length > 512 ||
      seen.has(key) ||
      typeof depth !== "number" ||
      !Number.isInteger(depth) ||
      depth < 0 ||
      depth > 16 ||
      !levels[depth]
    )
      throw new Error("A page or group is in an invalid position.")
    seen.add(key)
    const siblings = levels[depth]!
    levels.length = depth + 1
    if (typeof document === "string") {
      const page =
        newPage && document === documentKey(newPage.identity)
          ? newPage
          : state.byIdentity.get(document)
      if (!page || placed.has(document) || !allowed.has(document))
        throw new Error("Choose a page from this sidebar.")
      placed.add(document)
      resultRows.push({
        key,
        depth,
        title: page.title,
        document,
        route: (basePath ?? "") + page.route,
      })
      const { scope, id } = page.identity
      siblings.push({ kind: "document", ref: { scope, id }, id: key, omitWhenHidden: true })
    } else {
      if (typeof title !== "string" || !title.trim() || /[\r\n]/.test(title) || title.length > 100)
        throw new Error("Enter a group name with up to 100 characters.")
      resultRows.push({ key, depth, title: title.trim() })
      const children: NavigationDefinition[] = []
      siblings.push(nav.group(title.trim(), children, { id: key }))
      levels.push(children)
    }
  }
  if ([...allowed].some((document) => !placed.has(document)))
    throw new Error("Move pages out of a group before removing it.")

  // Keep discoveries after this write available, without duplicating pages already placed.
  roots.push(
    nav.directory(".", {
      id: remainderID,
      title: "Unsorted",
      flatten: true,
      exclude: [...new Set([...state.excluded, ...placed])].sort(),
    }),
  )
  const text = JSON.stringify(roots, null, 2) + "\n"
  return { text, resultRows }
}

async function validateSidebar(
  root: string,
  snapshot: Awaited<ReturnType<typeof captureExpected>>,
) {
  const updated = await prepareProjectAnalysis(root, snapshot)
  const docs = await updated.model.compile()
  const { index } = validateSemantics(docs, { ...updated.definition, snapshot })
  compileProjectNavigation(updated.definition, docs, index, snapshot)
}

export async function createSidebarPage(
  root: string,
  manifest: Manifest,
  input: { group: string; slug: string; title: string; review?: string },
) {
  async function plan() {
    const state = await sidebarSource(root, manifest)
    const index = state.rows.findIndex(({ key, document }) => key === input.group && !document)
    if (index === -1) throw new Error("Choose a group from this sidebar.")
    const group = state.rows[index]!
    let end = index + 1
    while (state.rows[end] && state.rows[end]!.depth > group.depth) end++
    const scopes = new Set(
      state.rows.slice(index + 1, end).flatMap(({ document }) => {
        const page = document && state.byIdentity.get(document)
        return page ? [page.identity.scope] : []
      }),
    )
    const scope = scopes.size === 1 ? [...scopes][0]! : ""
    const path = scope ? scope + "/" + input.slug : input.slug
    const candidate = await newDocument(root, { path, title: input.title })
    if (!("identity" in candidate) || candidate.snapshot !== state.snapshot.revision)
      throw new Error("The project changed. Review the new page again.")
    const identity = documentKey(candidate.identity)
    const rows = state.rows.toSpliced(end, 0, {
      key: "page-" + identity,
      document: identity,
      depth: group.depth + 1,
      title: input.title,
    })
    const { text } = sidebarCandidate(state, rows, manifest.basePath, {
      identity: candidate.identity,
      route: candidate.route,
      title: input.title,
    })
    const files = [
      { file: candidate.file, before: null, after: candidate.source },
      { file: state.file, before: state.original?.text ?? null, after: text },
    ]
    const snapshot = state.snapshot.revision
    const review = digest(canonicalJson([snapshot, input.group, files]))
    const route = (manifest.basePath ?? "") + candidate.route
    let proposed = state.snapshot
    for (const file of files) proposed = replaceSnapshotInput(proposed, file.file, file.after)
    await validateSidebar(root, proposed)
    return { files, route, review, snapshot }
  }

  if (!input.review) {
    const { review, route } = await plan()
    return { review, route }
  }
  return withSourceLock(root, async () => {
    const { files, route, review, snapshot } = await plan()
    if (review !== input.review) throw new Error("The project changed. Review the new page again.")
    await captureExpected(root, snapshot)
    await writeRefactor(root, { files, review, snapshot }, false, {
      scope: "authoring",
      resumePending: true,
    })
    return { review, route }
  })
}

export async function organizeSidebar(root: string, manifest: Manifest, body: unknown) {
  if (!isObject(body)) throw invalidNavigation()
  if (body.revision === undefined && body.rows === undefined) {
    const state = await sidebarSource(root, manifest)
    return { revision: state.snapshot.revision, rows: state.rows }
  }
  const { revision, rows } = body
  if (typeof revision !== "string" || !Array.isArray(rows) || !rows.every(isObject))
    throw invalidNavigation()
  return withSourceLock(root, async () => {
    const state = await sidebarSource(root, manifest, revision)
    const { text, resultRows } = sidebarCandidate(state, rows, manifest.basePath)
    const snapshot = replaceSnapshotInput(state.snapshot, state.file, text)
    await validateSidebar(root, snapshot)

    if (state.original) {
      const path = await projectPath(root, state.file)
      await replaceSource(path, state.file, state.original.revision, text)
    } else {
      const path = resolve(root, state.file)
      const parent = dirname(path)
      if (
        (await realpath(parent)) !== resolve(await realpath(root), dirname(state.file)) ||
        !(await lstat(parent)).isDirectory()
      )
        throw invalidNavigation()
      await createSource(path, text)
    }
    return { revision: snapshot.revision, rows: resultRows }
  })
}

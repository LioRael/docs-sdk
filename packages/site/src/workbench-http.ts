import { DocsError, isDocsError, operationDiagnostic } from "@docs-sdk-dev/core"
import { readFile } from "node:fs/promises"
import { join, posix } from "node:path"
import { fileURLToPath } from "node:url"
import { newDocument } from "@docs-sdk-dev/node/internal/authoring"
import type { IncomingMessage, ServerResponse } from "node:http"
import { documentEntityId, variantId, type Manifest } from "@docs-sdk-dev/reader"
import { contextParameter } from "@docs-sdk-dev/web/context-url"
import { previewScaffold } from "@docs-sdk-dev/node/internal/registry"
import {
  applyArchive,
  archivedPages,
  previewArchive,
  applyWorkbench,
  inlineWorkbenchSource,
  organizeSidebar,
  createSidebarPage,
  devConfigDraft,
  patchDevConfig,
  previewDevConfig,
  readDevConfig,
  readDevLayout,
  saveDevConfig,
  saveDevLayout,
  previewWorkbench,
  renderWorkbenchDraft,
  sidebarWorkbenchDraft,
  scaffoldWorkbenchSource,
  workbenchSource,
  workbenchSettings,
} from "@docs-sdk-dev/node/internal/site-build"
import { buildDevToolbar, buildWorkbench } from "./workbench-bundle.js"

import { buildClient, type WorkbenchEditor } from "./workbench-compile.js"

const path = "/__docs/workbench"
const style = `*{box-sizing:border-box}body{margin:0;font:15px/1.5 system-ui;color:CanvasText;background:Canvas;color-scheme:light dark}main{max-width:1100px;margin:auto;padding:24px}header,nav,.actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}header{justify-content:space-between;padding-bottom:12px}h1{font-size:22px;margin:0}h2{font-size:17px}label,[data-slot=field],[data-slot=select-label]{display:grid;gap:6px;margin:14px 0 6px}[data-slot=select-trigger]{display:inline-flex;align-items:center;gap:8px}[data-slot=checkbox]{width:1.75rem;height:1.75rem;padding:0}button,select,textarea,input{font:inherit;color:inherit;background:ButtonFace;border:0;border-radius:4px;padding:6px 10px}textarea,pre{width:100%;font:14px/1.55 ui-monospace,monospace;tab-size:2}textarea{min-height:22rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:ButtonFace;border-radius:4px;padding:8px 12px}.diff{display:grid;grid-template-columns:1fr 1fr;gap:18px}.diff>*{min-width:0}a{color:LinkText}button:disabled{opacity:.55}.workspace{display:grid;grid-template-columns:minmax(12rem,16rem) minmax(0,1fr);gap:24px;margin-top:16px}.documents{display:block;align-self:start;max-height:80vh;overflow:auto}.documents ul{list-style:none;padding:0;margin:0}.documents ul ul{padding-inline-start:12px}.documents button[data-slot=collapsible-trigger]{display:flex;align-items:center;gap:6px;font-weight:600;background:none}.documents button[data-slot=collapsible-trigger]:is(:hover,[aria-expanded=true]){background:ButtonFace}.documents button[data-slot=collapsible-trigger][aria-expanded=true] svg{fill:color-mix(in srgb,currentColor 20%,transparent)}.documents button{display:block;text-align:start;border:0;width:100%;padding:6px}.documents small{display:block;font-size:.8em}.documents [aria-current=page]{background:Highlight;color:HighlightText}.editor{min-width:0}@media(max-width:650px){.workspace{display:block}.documents{max-height:30vh;margin-bottom:16px}main{padding:14px}.diff{display:block}}`

type Fields = Record<string, unknown>
const isFields = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isStrings = (value: unknown): value is Record<string, string> =>
  isFields(value) && Object.values(value).every((item) => typeof item === "string")
/** The request body's fields. JSON arrays and primitives carry none of the fields a route reads. */
const fieldsOf = (input: unknown): Fields => (isFields(input) ? input : {})

// Each check below reports the error its operation reports for the same field.
const configError = (message: string) =>
  new DocsError("DOCS_DEV_CONFIG", message, { source: "docs.config.ts" })
const fileError = () =>
  new DocsError(
    "DOCS_WORKBENCH_SOURCE",
    "Choose a locally owned Markdown, MDX or native JSON page.",
  )

// Impact reports identify semantic variants. A single authored page can have
// several of them at one site route, with reading choices carried in the URL.
function reviewLinks(manifest: Manifest) {
  const hidden = new Set(
    (manifest.dimensionDeclarations ?? []).flatMap(({ definitions }) =>
      Object.entries(definitions).flatMap(([name, axis]) => (axis.url === false ? [name] : [])),
    ),
  )
  return (doc: Manifest["documents"][number]) => {
    const id = documentEntityId(doc.identity)
    const edition = doc.identity.dimensions
    const links: Record<string, string> = { [variantId(id, edition)]: "" }
    const selectors = [
      doc.contextDefaults ?? doc.availability,
      ...(doc.contextVariants ?? []).map((variant) => variant.context),
    ]
    for (const selector of selectors) {
      if (!selector) continue
      const context = { ...doc.availability, ...selector }
      const params = new URLSearchParams()
      for (const [name, value] of Object.entries(context)) {
        if (!Object.hasOwn(edition, name) && !hidden.has(name))
          params.set(contextParameter(name), value)
      }
      links[variantId(id, { ...edition, ...context })] = params.size ? "?" + params : ""
    }
    return links
  }
}

// Trust only revisions from the active publication. Inline
// edits also require an unambiguous mapping from rendered sections to the file.
function publishedMarkdown(
  document: Manifest["documents"][number] | undefined,
  file: string,
  revisions?: Readonly<Record<string, string>>,
) {
  const sections =
    document?.mode === "markdown" &&
    !document.contextVariants?.length &&
    !document.template &&
    document.origin?.kind !== "generated" &&
    document.origin?.kind !== "overlay"
      ? document.sections.filter(({ provenance }) =>
          provenance.every((item) => item.source === file && !item.git),
        )
      : []
  const revision =
    document &&
    !document.origin &&
    !document.provenance.some((item) => item.git) &&
    document.provenance.some((item) => item.layer === "entry" && item.source === file)
      ? revisions?.[file]
      : undefined
  return { sections, revision }
}

function configEdit(input: unknown) {
  const { expected, candidate, review } = fieldsOf(input)
  if (typeof expected !== "string")
    throw configError("The configuration changed on disk. Reload it before saving.")
  if (typeof candidate !== "string") throw configError("Expected configuration source text.")
  return { edit: { expected, candidate }, review }
}

function sourceEdit(input: unknown) {
  const { file, expected, candidate, review } = fieldsOf(input)
  if (typeof file !== "string") throw fileError()
  if (typeof expected !== "string")
    throw new DocsError("DOCS_PLAN_STALE", "The source changed. Reload it before editing.", {
      source: file,
    })
  if (typeof candidate !== "string")
    throw new DocsError("DOCS_WORKBENCH_SOURCE", "Expected candidate text.")
  return { edit: { file, expected, candidate }, review }
}

function scaffoldRequest(input: unknown) {
  const { identity, format, review } = fieldsOf(input)
  if (
    !isFields(identity) ||
    typeof identity.scope !== "string" ||
    typeof identity.id !== "string" ||
    !(
      identity.dimensions === undefined ||
      identity.dimensions === null ||
      isStrings(identity.dimensions)
    )
  )
    throw new DocsError(
      "DOCS_SCAFFOLD_SOURCE",
      "Select an exact generated edition without an authored replacement or overlay.",
    )
  const dimensions = identity.dimensions
  // Scaffolding treats any other format as native JSON.
  const kind: Parameters<typeof previewScaffold>[1]["format"] =
    format === "markdown" || format === "mdx" || format === "overlay" ? format : "json"
  return {
    scaffold: {
      identity: { scope: identity.scope, id: identity.id, ...(dimensions && { dimensions }) },
      format: kind,
    },
    review,
  }
}

export function workbenchHandler(
  root: string,
  editor: WorkbenchEditor | undefined,
  publishSourceEdit: () => Promise<void>,
  studio?: (action: string, input: unknown, signal: AbortSignal) => Promise<unknown>,
) {
  let bundle: Promise<string> | undefined
  let toolbar: Promise<string> | undefined
  let editorBundle: Promise<string> | undefined
  let math: Promise<string> | undefined
  let codeTokens: Promise<string> | undefined
  let controls: Promise<string> | undefined
  let studioBundle: Promise<string> | undefined
  // The dev publication directory changes atomically. Avoid parsing its
  // full manifest on each typed character in a pinned preview.
  let previewManifest: { directory: string; manifest: Manifest } | undefined
  return async (
    request: IncomingMessage,
    response: ServerResponse,
    url: URL,
    directory: string,
    revisions?: Readonly<Record<string, string>>,
  ) => {
    const host = request.headers.host ?? ""
    const peer = request.socket.remoteAddress
    if (
      !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(peer ?? "") ||
      !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?$/.test(host)
    ) {
      response.writeHead(403).end()
      return
    }
    function send(status: number, type: string, body: string) {
      response.writeHead(status, {
        "content-type": type,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        "content-security-policy":
          "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
      })
      response.end(body)
    }
    try {
      if (
        !editor &&
        [
          "/editor.js",
          "/editor.css",
          "/math.js",
          // The public Studio source panel uses these read-only helpers for
          // syntax highlighting and matching a reviewed paragraph.
          ...(!studio ? ["/code-tokens.js", "/inline-source"] : []),
          "/sidebar-create-preview",
          "/sidebar-create-apply",
          "/sidebar-edit-draft",
          "/sidebar-organize",
          "/chrome-layout",
        ].some((route) => url.pathname === path + route)
      ) {
        send(404, "text/plain", "Inline editing is not installed.")
        return
      }
      if (studio && request.method === "GET" && url.pathname === "/__docs/studio") {
        // Enter DevTools on a real document, including projects mounted under a base path.
        const manifest = JSON.parse(
          await readFile(join(directory, "manifest.json"), "utf8"),
        ) as Manifest
        const authored = manifest.documents.find(
          (doc) =>
            doc.mode === "markdown" &&
            !doc.template &&
            !doc.contextVariants?.length &&
            doc.provenance.some(
              ({ source, layer, git }) =>
                layer === "entry" && !git && /^content\/.+\.mdx?$/.test(source),
            ),
        )
        const page = authored ?? manifest.documents[0]
        const target = new URL("http://" + host)
        target.pathname = (manifest.basePath ?? "") + (page?.route ?? "/")
        if (editor && authored) target.searchParams.set("__docs_edit", "1")
        response
          .writeHead(302, {
            location: target.href,
            "cache-control": "no-store",
            "content-security-policy": "frame-ancestors 'none'",
          })
          .end()
        return
      }
      if (request.method === "GET" && url.pathname === path + "/studio.js") {
        if (!studio) {
          send(404, "text/plain", "Start docs studio to use this operation.")
          return
        }
        const entry = fileURLToPath(new URL("../assets/studio.tsx", import.meta.url))
        studioBundle ??= buildClient(entry, root, { editor }).catch((error) => {
          studioBundle = undefined
          throw error
        })
        send(200, "text/javascript", await studioBundle)
        return
      }
      if (request.method === "GET" && url.pathname === path) {
        controls ??= readFile(
          new URL(import.meta.resolve("@docs-sdk-dev/web/ui-sdk-layout.css")),
          "utf8",
        ).then((css) => css.replace('@import "./ui-sdk-document-components.css";', ""))
        send(
          200,
          "text/html; charset=utf-8",
          '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Docs Workbench</title><style>' +
            (await controls) +
            style +
            '</style><main id="workbench"></main><script type="module" src="' +
            path +
            '/client.js"></script></html>',
        )
        return
      }
      if (request.method === "GET" && url.pathname === path + "/client.js") {
        bundle ??= buildWorkbench(root).catch((error) => {
          bundle = undefined
          throw error
        })
        send(200, "text/javascript", await bundle)
        return
      }
      if (request.method === "GET" && url.pathname === path + "/toolbar.js") {
        toolbar ??= buildDevToolbar(root).catch((error) => {
          toolbar = undefined
          throw error
        })
        send(200, "text/javascript", await toolbar)
        return
      }
      if (editor && request.method === "GET" && url.pathname === path + "/editor.js") {
        editorBundle ??= buildClient(editor.browser, root, { editor, preserveExports: true }).catch(
          (error) => {
            editorBundle = undefined
            throw error
          },
        )
        send(200, "text/javascript", await editorBundle)
        return
      }
      if (editor && request.method === "GET" && url.pathname === path + "/math.js") {
        const entry = fileURLToPath(new URL("../assets/math.ts", import.meta.url))
        math ??= buildClient(entry, root, { editor, preserveExports: true }).catch((error) => {
          math = undefined
          throw error
        })
        send(200, "text/javascript", await math)
        return
      }
      if (
        (editor || studio) &&
        request.method === "GET" &&
        url.pathname === path + "/code-tokens.js"
      ) {
        const entry = fileURLToPath(new URL("../assets/editor-code-tokens.ts", import.meta.url))
        codeTokens ??= buildClient(entry, root, { editor, preserveExports: true }).catch(
          (error) => {
            codeTokens = undefined
            throw error
          },
        )
        send(200, "text/javascript", await codeTokens)
        return
      }
      if (editor && request.method === "GET" && url.pathname === path + "/editor.css") {
        const styles = await Promise.all([
          readFile(
            new URL(import.meta.resolve("@docs-sdk-dev/web/internal/preference-panel.css")),
            "utf8",
          ),
          readFile(editor.stylesheet, "utf8"),
        ])
        send(200, "text/css", styles.join("\n"))
        return
      }
      if (request.method === "GET" && url.pathname === path + "/toolbar.css") {
        const styles = [new URL("../assets/dev-toolbar.css", import.meta.url)]
        if (studio)
          styles.push(
            new URL(import.meta.resolve("@docs-sdk-dev/web/segmented-control.css")),
            new URL("../assets/studio.css", import.meta.url),
            new URL("../assets/studio-inline.css", import.meta.url),
            new URL("../assets/studio-settings.css", import.meta.url),
          )
        send(
          200,
          "text/css",
          (await Promise.all(styles.map((file) => readFile(file, "utf8")))).join("\n"),
        )
        return
      }
      if (
        request.method !== "POST" ||
        request.headers.origin !== "http://" + host ||
        request.headers["content-type"] !== "application/json"
      ) {
        send(403, "text/plain", "Expected a same-origin Workbench request.")
        return
      }
      const chunks: Buffer[] = []
      let length = 0
      for await (const bytes of request) {
        length += bytes.length
        if (length > 4 * 1024 * 1024) {
          send(413, "text/plain", "Request exceeds the Workbench edit limit.")
          return
        }
        chunks.push(bytes)
      }
      const input: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"))
      let result
      switch (url.pathname.slice(path.length)) {
        case "/archives":
        case "/archive-preview":
        case "/archive-apply":
        case "/archive-restore": {
          if (!studio) {
            send(404, "text/plain", "Start docs studio to manage archived pages.")
            return
          }
          if (url.pathname === path + "/archives") {
            result = await archivedPages(root)
            break
          }
          const { file, review } = fieldsOf(input)
          if (typeof file !== "string") throw fileError()
          if (url.pathname === path + "/archive-preview") {
            result = await previewArchive(root, file)
            break
          }
          if (typeof review !== "string") throw new Error("Choose a reviewed archive.")
          result = await applyArchive(
            root,
            file,
            review,
            url.pathname === path + "/archive-restore",
          )
          await publishSourceEdit()
          break
        }
        case "/studio": {
          if (!studio) {
            send(404, "text/plain", "Start docs studio to use this operation.")
            return
          }
          const { action, params } = fieldsOf(input)
          if (typeof action !== "string") throw new Error("Choose a Studio operation.")
          const controller = new AbortController()
          response.once("close", () => controller.abort())
          result = await studio(action, params, controller.signal)
          if (action === "settings") {
            const manifest = JSON.parse(
              await readFile(join(directory, "manifest.json"), "utf8"),
            ) as Manifest
            const config = await readDevConfig(root).catch(() => undefined)
            result = {
              ...fieldsOf(result),
              ...(config?.values.title && { project: config.values.title }),
              editor: !!editor,
              basePath: manifest.basePath ?? "",
              buildRevision: manifest.buildRevision,
            }
          }
          if (["apply", "revert", "new-apply", "move-apply"].includes(action))
            await publishSourceEdit()
          break
        }
        case "/config":
          result = await readDevConfig(root)
          break
        case "/config-fields": {
          const { source } = fieldsOf(input)
          if (typeof source !== "string") throw new Error("Expected configuration source.")
          result = devConfigDraft(source)
          break
        }
        case "/config-field": {
          const { source: current, field, value } = fieldsOf(input)
          if (
            typeof current !== "string" ||
            typeof field !== "string" ||
            (value !== null && typeof value !== "string")
          )
            throw configError("Choose a supported configuration field.")
          const source = patchDevConfig(current, field, value)
          result = { source, ...devConfigDraft(source) }
          break
        }
        case "/config-preview": {
          const checked = await previewDevConfig(root, configEdit(input).edit)
          result = devConfigDraft(checked.candidate)
          break
        }
        case "/config-reset": {
          const current = await readDevConfig(root)
          result = devConfigDraft(current.source)
          break
        }
        case "/config-review":
          result = await previewDevConfig(root, configEdit(input).edit)
          break
        case "/config-save": {
          const { edit, review } = configEdit(input)
          if (typeof review !== "string")
            throw configError("Review the current draft before saving.")
          result = await saveDevConfig(root, { ...edit, review })
          break
        }
        case "/chrome-layout": {
          const body: unknown = input
          if (body && typeof body === "object" && "revision" in body && "changes" in body) {
            result = await saveDevLayout(root, body.revision, body.changes)
            await publishSourceEdit()
          } else {
            const layout = await readDevLayout(root).catch((error: unknown) => {
              if (
                fieldsOf(input).probe === true &&
                isDocsError(error) &&
                error.code === "DOCS_DEV_CONFIG"
              )
                return { unavailable: error.message }
              throw error
            })
            if ("unavailable" in layout) {
              result = layout
              break
            }
            const manifest = JSON.parse(
              await readFile(join(directory, "manifest.json"), "utf8"),
            ) as Manifest
            result = {
              ...layout,
              dimensions: [
                ...new Set([
                  ...(manifest.dimensionGraph ?? []).map(({ name }) => name),
                  ...manifest.documents.flatMap(({ identity }) => Object.keys(identity.dimensions)),
                ]),
              ].sort(),
              views: [...new Set((manifest.navigationViews ?? []).map(({ name }) => name))].sort(),
            }
          }
          break
        }
        case "/sidebar-organize": {
          const manifest = JSON.parse(
            await readFile(join(directory, "manifest.json"), "utf8"),
          ) as Manifest
          const body: unknown = input
          // Capability probes can legitimately find custom navigation. Actual edits still fail.
          result = await organizeSidebar(root, manifest, body).catch((error: unknown) => {
            const input = fieldsOf(body)
            if (
              input.probe === true &&
              !("revision" in input || "rows" in input) &&
              isDocsError(error) &&
              error.code === "DOCS_SIDEBAR_AUTHORED"
            )
              return { unavailable: error.message }
            throw error
          })
          if (body && typeof body === "object" && "revision" in body) await publishSourceEdit()
          break
        }
        case "/sidebar-create-preview":
        case "/sidebar-create-apply":
        case "/sidebar-edit-draft":
        case "/inline-source":
        case "/page-settings":
        case "/source":
        case "/pages": {
          const manifest = JSON.parse(
            await readFile(join(directory, "manifest.json"), "utf8"),
          ) as Manifest
          if (url.pathname === path + "/source") {
            const { file } = fieldsOf(input)
            if (typeof file !== "string") throw fileError()
            const document = manifest.documents.find((doc) =>
              doc.provenance.some((item) => item.layer === "entry" && item.source === file),
            )
            result = await workbenchSource(
              root,
              file,
              publishedMarkdown(document, file, revisions).revision,
            )
            break
          }
          const links =
            studio && url.pathname === path + "/pages" ? reviewLinks(manifest) : undefined
          const pages = manifest.documents.map((doc) => ({
            key: doc.key,
            ...(links && { reviewQueries: links(doc) }),
            title: doc.title,
            route: (manifest.basePath ?? "") + doc.route,
            identity: doc.identity,
            origin: doc.origin,
            template: doc.template,
            file:
              doc.origin?.authored ??
              doc.provenance.find(
                ({ source, layer }) =>
                  layer === "entry" && /^content\/.+\.(?:mdx?|doc\.json)$/.test(source),
              )?.source,
          }))
          if (url.pathname.startsWith(path + "/sidebar-create-")) {
            const body: unknown = input
            if (typeof body !== "object" || body === null || Array.isArray(body))
              throw new Error("Expected a page creation request.")
            const {
              route: requestedRoute,
              slug,
              title,
              review,
              group,
            } = body as Record<string, unknown>
            if (
              typeof slug !== "string" ||
              !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
              slug.length > 70
            )
              throw new Error("Use a page name with lowercase letters, digits and single hyphens.")
            if (
              slug === "index" ||
              typeof title !== "string" ||
              !title.trim() ||
              title.length > 200 ||
              /[\r\n<>`]|#\s*$/.test(title)
            )
              throw new Error("Use a new page name and a single line of plain title text.")
            const applying = url.pathname === path + "/sidebar-create-apply"
            const reviewed =
              applying && typeof review === "string" && /^[0-9a-f]{64}$/.test(review)
                ? { review }
                : undefined
            if (applying && !reviewed) throw new Error("Review the new page before creating it.")
            if (group !== undefined) {
              if (typeof group !== "string") throw new Error("Choose a group from this sidebar.")
              result = await createSidebarPage(root, manifest, {
                group,
                slug,
                title: title.trim(),
                ...reviewed,
              })
              if (applying) await publishSourceEdit()
              break
            }
            const matches = pages.filter(({ route }) => route === requestedRoute)
            const page = matches.length === 1 && matches[0]
            const file = page && page.file
            if (!file || !page || Object.keys(page.identity.dimensions).length)
              throw new Error("Choose a locally authored page without edition dimensions.")
            await inlineWorkbenchSource(root, file, page.title)
            const folder = posix.dirname(file)
            const relative =
              folder === "content/pages" || folder === "content"
                ? ""
                : folder.replace(/^content\/(?:pages\/)?/, "")
            if (!file.startsWith("content/") || relative !== page.identity.scope)
              throw new Error("This document’s navigation scope differs from its source folder.")
            const address = relative ? relative + "/" + slug : slug
            const created = await newDocument(
              root,
              {
                path: address,
                title: title.trim(),
                format: "markdown",
                ...reviewed,
              },
              folder + "/" + slug + ".md",
            )
            result =
              "route" in created
                ? { ...created, route: (manifest.basePath ?? "") + created.route }
                : created
            if (applying) await publishSourceEdit()
          } else if (url.pathname === path + "/sidebar-edit-draft") {
            const body: unknown = input
            if (typeof body !== "object" || body === null || Array.isArray(body))
              throw new Error("Expected a sidebar edit request.")
            const {
              route: requestedRoute,
              kind,
              title: suppliedTitle,
            } = body as Record<string, unknown>
            const matches = pages.filter(({ route }) => route === requestedRoute)
            const page = matches.length === 1 ? matches[0] : undefined
            if (!page?.file || !/\.mdx?$/.test(page.file))
              throw new Error("Choose a locally authored Markdown or MDX page.")
            if (kind === "hide") {
              result = await sidebarWorkbenchDraft(root, page.file, page.title, { kind: "hide" })
            } else {
              const title = typeof suppliedTitle === "string" ? suppliedTitle.trim() : ""
              if (kind !== "rename" || !title || title.length > 200 || /[\r\n<>`]|#$/.test(title))
                throw new Error("Use a single line of plain title text.")
              result = await sidebarWorkbenchDraft(root, page.file, page.title, {
                kind: "rename",
                title,
              })
            }
          } else if (url.pathname === path + "/page-settings") {
            if (!studio) {
              send(404, "text/plain", "Start docs studio to edit page settings.")
              return
            }
            const { route, key } = fieldsOf(input)
            const matches = pages.filter(
              (page) => page.route === route && (key === undefined || page.key === key),
            )
            const page = matches.length === 1 ? matches[0] : undefined
            if (!page?.file || !/\.mdx?$/.test(page.file)) throw fileError()
            const document = manifest.documents.find(({ key }) => key === page.key)
            const { revision } = publishedMarkdown(document, page.file, revisions)
            const current = await workbenchSource(root, page.file, revision)
            if (revision && revision !== current.revision)
              throw new Error("Reload the updated page before editing.")
            const views = [
              ...new Set((manifest.navigationViews ?? []).map(({ name }) => name)),
            ].sort()
            result = { page, views, ...current, ...workbenchSettings(page.file, current.source) }
          } else if (url.pathname === path + "/inline-source") {
            const requestedRoute = fieldsOf(input).route
            const matches = pages.filter(({ route }) => route === requestedRoute)
            const page = matches.length === 1 && matches[0]
            if (studio && page && fieldsOf(input).probe === true && !page.file?.match(/\.mdx?$/)) {
              result = {
                unavailable: "This page is read-only here. Open Studio for source options.",
              }
              break
            }
            if (!page || !page.file) throw new Error("This route has no unambiguous local source.")
            const document = manifest.documents.find(({ key }) => key === page.key)
            const { sections, revision } = publishedMarkdown(document, page.file, revisions)
            const source = await inlineWorkbenchSource(root, page.file, page.title, revision)
            const bodySections = sections
              .filter(({ provenance }) =>
                provenance.some((item) => item.revision === source.revision),
              )
              .map(({ id }) => id)
            result = { ...source, bodySections }
          } else result = pages
          break
        }
        case "/draft-preview": {
          if (!studio) {
            send(404, "text/plain", "Start docs studio to preview drafts.")
            return
          }
          const controller = new AbortController()
          response.once("close", () => controller.abort())
          const { edit } = sourceEdit(input)
          const route = fieldsOf(input).route
          if (previewManifest?.directory !== directory)
            previewManifest = {
              directory,
              manifest: JSON.parse(
                await readFile(join(directory, "manifest.json"), "utf8"),
              ) as Manifest,
            }
          const { manifest } = previewManifest
          const page = manifest.documents.find(
            (doc) => (manifest.basePath ?? "") + doc.route === route,
          )
          if (
            !page ||
            !page.provenance.some(
              (item) => item.layer === "entry" && item.source === edit.file && !item.git,
            )
          )
            throw fileError()
          const { sections } = publishedMarkdown(page, edit.file, revisions)
          result = await renderWorkbenchDraft(
            root,
            edit,
            {
              key: page.key,
              route: page.route,
              outlineView:
                (page.outlineView === undefined ? manifest.outlineView : page.outlineView) ??
                undefined,
              section:
                sections.length === 1 && page.sections.length === 1 ? sections[0]!.id : undefined,
            },
            controller.signal,
          )
          break
        }
        case "/preview": {
          const controller = new AbortController()
          response.once("close", () => controller.abort())
          result = await previewWorkbench(root, sourceEdit(input).edit, controller.signal)
          break
        }
        case "/apply": {
          const { edit, review } = sourceEdit(input)
          if (typeof review !== "string")
            throw new DocsError("DOCS_OPERATION_INPUT", "Expected a reviewed refactor digest.")
          result = await applyWorkbench(root, { ...edit, review })
          // Inline editing reloads after apply. Wait for the dev host to publish
          // the edit rather than reloading between the write and the file watcher.
          await publishSourceEdit()
          break
        }
        case "/scaffold-preview":
          result = await previewScaffold(root, scaffoldRequest(input).scaffold)
          break
        case "/scaffold-apply": {
          const { scaffold, review } = scaffoldRequest(input)
          if (typeof review !== "string")
            throw new DocsError(
              "DOCS_PLAN_STALE",
              "Preview the current generated edition before applying.",
            )
          result = await scaffoldWorkbenchSource(root, { ...scaffold, review })
          break
        }
        default:
          send(404, "text/plain", "Unknown Workbench operation.")
          return
      }
      if (!response.destroyed) send(200, "application/json", JSON.stringify(result))
    } catch (error) {
      if (response.destroyed) return
      send(
        400,
        "application/json",
        JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
          ...(isDocsError(error) && { diagnostics: [operationDiagnostic(error)] }),
        }),
      )
    }
  }
}

import { posix } from "node:path"
import {
  DocsError,
  metadataDocumentSourceStem,
  type Document,
  type MetadataLayer,
} from "@docs-sdk-dev/core"
import type { AccessView, AccessViewPlan } from "@docs-sdk-dev/core"
import type { MetadataDefinition } from "@docs-sdk-dev/core"
import type { Snapshot } from "./project.js"

const imageTypes = ["png", "jpg", "jpeg", "webp", "avif", "gif"] as const
const assetTypes = new Set([...imageTypes, "svg", "woff", "woff2", "ttf", "otf"])

export function metadataSourceAsset(value: string, source: string, site?: string) {
  if (site && /^https?:\/\//i.test(value)) {
    const url = URL.parse(value)
    const root = URL.parse(site)
    if (!url || !root || url.origin !== root.origin) return
    const mount = root.pathname.replace(/\/$/, "")
    if (!url.pathname.startsWith(mount + "/")) return
    value = url.pathname.slice(mount.length)
  }
  if (!value || /[\\\x00-\x1f?#]/.test(value) || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) return
  let named: string
  try {
    named = decodeURIComponent(value)
  } catch {
    return
  }
  if (/[\\\x00-\x1f?#]/.test(named) || /%(?:2f|5c)/i.test(value)) return
  const path = named.startsWith("/")
    ? "public" + posix.normalize(named)
    : posix.normalize(posix.join(posix.dirname(source), named))
  if (
    path.startsWith("content/") ||
    path.startsWith("public/") ||
    path.startsWith("protected-assets/")
  )
    return path
}

export function metadataDocumentSidecars(document: Document) {
  const source =
    document.origin?.authored ?? document.metadataSource ?? document.provenance[0]?.source
  const stem = source && source.startsWith("content/") && metadataDocumentSourceStem(source)
  return stem ? imageTypes.map((extension) => stem + ".og." + extension) : []
}

/** Interpret the same edition-folder convention used by document discovery. */
export function projectMetadataLayer(
  definition: MetadataDefinition,
  source: string,
  inferred?: { id: string; directory: boolean },
  defaultPriority = 0,
): MetadataLayer {
  const context: Record<string, string> = Object.create(null)
  const parts = (inferred?.id ?? "").split("/").filter(Boolean)
  const location = parts.filter((part) => {
    if (!part.startsWith("@")) return true
    const match = /^@([a-z0-9]+(?:[.-][a-z0-9]+)*)=([a-zA-Z0-9]+(?:[._-][a-zA-Z0-9]+)*)$/.exec(part)
    if (!match || Object.hasOwn(context, match[1]!))
      throw new DocsError("DOCS_METADATA_INVALID", "Use distinct @dimension=value folders.", {
        source,
      })
    context[match[1]!] = match[2]!
    return false
  })
  for (const [name, value] of Object.entries(definition.context ?? {})) {
    if (Object.hasOwn(context, name) && context[name] !== value)
      throw new DocsError(
        "DOCS_METADATA_INVALID",
        `The file's folder already selects ${name}=${context[name]}.`,
        { source },
      )
    context[name] = value
  }
  const document =
    definition.document ?? (inferred && !inferred.directory ? location.join("/") : undefined)
  const scope = definition.scope ?? (inferred?.directory ? location.join("/") : undefined)
  const documentSource =
    inferred && !inferred.directory && !definition.document
      ? source.replace(/\.metadata\.(?:ts|mts|js|mjs)$/, "")
      : undefined
  const directorySource =
    inferred?.directory && !definition.scope ? posix.dirname(source) : undefined
  return {
    source,
    value: definition.value,
    priority: definition.priority ?? defaultPriority,
    ...(document && { document }),
    ...(documentSource && { documentSource }),
    ...(directorySource && { directorySource }),
    ...(scope && { scope }),
    ...(Object.keys(context).length && { context }),
  }
}

/** Only the routes available to an anonymous reader participate in convention discovery. */
export function metadataImageLayers(
  snapshot: Snapshot | undefined,
  documents: readonly Document[],
  allowsAsset: (path: string) => boolean = () => true,
): MetadataLayer[] {
  if (!snapshot) return []
  function find(paths: readonly string[], document?: string): MetadataLayer[] {
    const images = paths.filter((path) => snapshot!.files.get(path)?.bytes && allowsAsset(path))
    if (images.length > 1)
      throw new DocsError(
        "DOCS_METADATA_CONFLICT",
        "Choose one conventional social image: " + images.join(", ") + ".",
        { source: images[0] },
      )
    const source = images[0]
    return source
      ? [
          {
            source,
            document,
            convention: true,
            value: { openGraph: { image: "./" + posix.basename(source) } },
          },
        ]
      : []
  }
  return [
    ...find(imageTypes.map((extension) => "content/og." + extension)),
    ...documents.flatMap((document) => find(metadataDocumentSidecars(document), document.key)),
  ]
}

/** Reuse the publication's anonymous asset decision for public files and protected sidecars. */
export function metadataAssetFilter(plan?: AccessViewPlan, view?: AccessView, snapshot?: Snapshot) {
  if (!plan || !view) return () => true
  const sources = new Set(plan.privateSources)
  const stems = new Set(
    plan.privateSources.flatMap((path) => metadataDocumentSourceStem(path) ?? []),
  )
  const restrictedRevisions = new Set(
    [...plan.privateAssets, ...(plan.privateMetadataAssets ?? [])].flatMap((route) => {
      const file = snapshot?.files.get(route.slice(1)) ?? snapshot?.files.get("public" + route)
      return file ? [file.revision] : []
    }),
  )
  return (path: string) => {
    if (sources.has(path)) return false
    const revision = snapshot?.files.get(path)?.revision
    if (revision && restrictedRevisions.has(revision)) return false
    if (path.startsWith("public/")) return view.allowsAsset(path.slice("public".length))
    if (path.startsWith("protected-assets/")) return view.allowsAsset("/" + path)
    if (Object.hasOwn(plan.assets, "/" + path)) return view.allowsAsset("/" + path)
    const sidecar = /^(.+)\.og\.[^.]+$/.exec(path)?.[1]
    return !(sidecar && stems.has(sidecar))
  }
}

/** Read only captured inputs. Publication decides which assets may be exposed. */
export function readMetadataAsset(snapshot: Snapshot | undefined, projectPath: string) {
  if (
    !snapshot ||
    !assetTypes.has(posix.extname(projectPath).slice(1).toLowerCase()) ||
    projectPath.split("/").some((part) => !part || part === "." || part === "..") ||
    /[\\\u0000-\u001f]/.test(projectPath)
  )
    return
  const file = snapshot.files.get(projectPath)
  if (!file?.bytes) return
  return { bytes: file.bytes(), revision: file.revision }
}

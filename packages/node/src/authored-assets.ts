import { posix } from "node:path"
import { canonicalJson, isSourceAssetPath, type Document } from "@docs-sdk-dev/core"
import { digest } from "./digest.js"
import type { Snapshot } from "./project-snapshot.js"

const extensions = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".avif",
  ".svg",
  ".mp3",
  ".mp4",
  ".ogg",
  ".webm",
  ".pdf",
  ".txt",
  ".csv",
  ".zip",
])

/** Images, media and downloads referenced in prose are copied from captured project inputs. */
export function authoredAssets(snapshot: Snapshot) {
  const paths = new Map<string, string>()
  const published = new Map<string, { source: string; revision: string; bytes: () => Uint8Array }>()
  for (const [source, input] of snapshot.files) {
    const ext = posix.extname(source).toLowerCase()
    if (
      !extensions.has(ext) ||
      !input.bytes ||
      input.git ||
      /^(?:public|protected-assets|sources)\//.test(source) ||
      source.split("/").some((part) => part.startsWith("."))
    )
      continue
    const path = "resource-assets/authored/" + digest(canonicalJson([source, input.revision])) + ext
    paths.set(source, path)
    published.set(path, { source, revision: input.revision, bytes: input.bytes })
  }

  function resolve(owner: string, relative: string, allowed?: ReadonlySet<string>) {
    if (/%(?:2f|5c)/i.test(relative)) return
    let file: string
    try {
      file = decodeURIComponent(relative)
    } catch {
      return
    }
    const source = posix.normalize(posix.join(posix.dirname(owner), file))
    if (!isSourceAssetPath(source) || (allowed && !allowed.has(source))) return
    const path = paths.get(source)
    if (path) return "/" + path
  }

  function assetPath(href: string) {
    const path = href.split(/[?#]/, 1)[0]?.slice(1)
    if (href.startsWith("/") && path && published.has(path)) return path
  }

  function attach(document: Document, output: Map<string, Uint8Array> | undefined): Document {
    let changed = false
    const sections = document.sections.map((section) => {
      let sectionChanged = false
      const artifacts = section.artifacts.map((artifact) => {
        const assets = new Set((artifact.links ?? []).flatMap(({ url }) => assetPath(url) ?? []))
        if (!assets.size) return artifact
        const provenance = [...artifact.provenance]
        for (const path of assets) {
          const asset = published.get(path)!
          if (output && !output.has(path)) output.set(path, asset.bytes())
          if (
            !provenance.some(
              ({ source, revision }) => source === asset.source && revision === asset.revision,
            )
          )
            provenance.push({ source: asset.source, revision: asset.revision })
        }
        if (provenance.length === artifact.provenance.length) return artifact
        sectionChanged = true
        return { ...artifact, provenance }
      })
      if (!sectionChanged) return section
      changed = true
      return { ...section, artifacts }
    })
    return changed ? { ...document, sections } : document
  }
  return {
    paths,
    resolve,
    source(href: string) {
      const path = assetPath(href)
      return path === undefined ? undefined : published.get(path)?.source
    },
    attach,
  }
}

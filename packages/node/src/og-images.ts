import { randomUUID } from "node:crypto"
import { lstat, mkdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import {
  canonicalJson,
  createGenerationCache,
  DocsError,
  type GenerationPlan,
  type OgCardInput,
  type OgRenderAsset,
  type OgRenderInput,
  type OgRendererDefinition,
  type OgTemplateDefinition,
} from "@docs-sdk-dev/core"
import type { GeneratedImage, SocialImage } from "@docs-sdk-dev/core/metadata"
import { digest } from "./digest.js"
import { ogFallbackFonts, ogLanguage } from "./og-fonts.js"
import {
  defaultOgRenderer,
  defaultOgTemplate,
  defaultOgTemplateRevision,
  ogAssetPaths,
  ogDocumentationInput,
  ogEngineRevision,
  renderDocumentationCard,
  renderOgWithTakumi,
} from "./og-renderer.js"

export { defaultOgRenderer, defaultOgTemplate, ogAssetPaths }

const pngType = "image/png"
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const maxImageBytes = 4 * 1024 * 1024
const maxAssetBytes = 8 * 1024 * 1024
const maxAssets = 64
const pathPattern = /^resource-assets\/metadata\/og\/([a-f0-9]{64})\.png$/

export interface OgImageCache {
  read(key: string): Promise<Uint8Array | undefined>
  write(key: string, bytes: Uint8Array): Promise<void>
}

export interface OgImageEntry {
  path: string
  image: SocialImage
  supportsRuntime: boolean
  mode?: GeneratedImage["mode"]
  fallback?: SocialImage
  failure?: GeneratedImage["failure"]
  job: {
    revision: string
    template: string
    renderer: string
    width: number
    height: number
    document: OgCardInput
    props: OgRenderInput["props"]
    assets: readonly { path: string; revision: string }[]
  }
}

export interface OgImagesManifest {
  entries: readonly OgImageEntry[]
  assets: readonly { revision: string; base64: string }[]
}

export type OgImageResult =
  | {
      bytes: Uint8Array
      type: typeof pngType
      width: number
      height: number
      cache: "generated" | "disk" | "memory"
    }
  | { fallback?: SocialImage; error: string }

interface OgImagesOptions {
  root?: string
  cache?: OgImageCache
  manifest?: OgImagesManifest
  templates?: ReadonlyMap<string, OgTemplateDefinition> | readonly OgTemplateDefinition[]
  renderers?: ReadonlyMap<string, OgRendererDefinition> | readonly OgRendererDefinition[]
  onDiagnostic?(finding: { code: string; path: string; message: string }): void
}

function lookup<Definition extends { id: string }>(
  definitions: ReadonlyMap<string, Definition> | readonly Definition[] | undefined,
  id: string,
) {
  if (!definitions) return
  if ("get" in definitions) return definitions.get(id)
  return definitions.find((definition) => definition.id === id)
}

function dimensions(width: number, height: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 120 ||
    height < 63 ||
    width > 2400 ||
    height > 2400 ||
    width * height > 4_000_000
  ) {
    throw new DocsError(
      "DOCS_OG_DIMENSIONS",
      "Open Graph image dimensions must be 120–2400 × 63–2400 pixels, with at most 4 million pixels.",
    )
  }
}

function isPng(bytes: Uint8Array, width: number, height: number) {
  if (bytes.byteLength < 45 || bytes.byteLength > maxImageBytes) return false
  const buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const end = buffer.byteLength
  return (
    buffer.subarray(0, 8).equals(pngSignature) &&
    buffer.readUInt32BE(8) === 13 &&
    buffer.toString("ascii", 12, 16) === "IHDR" &&
    buffer.readUInt32BE(16) === width &&
    buffer.readUInt32BE(20) === height &&
    buffer.toString("ascii", end - 8, end - 4) === "IEND"
  )
}

function renderError(error: unknown) {
  return error instanceof Error ? error.message.replace(/[\r\n]/g, " ") : String(error)
}

export function createOgImages(options: OgImagesOptions = {}) {
  const root = resolve(options.root ?? process.cwd())
  const entries = new Map(options.manifest?.entries.map((entry) => [entry.path, entry]))
  const bytesByRevision = new Map(
    options.manifest?.assets.map((asset) => [
      asset.revision,
      Buffer.from(asset.base64, "base64") as Uint8Array,
    ]),
  )
  const rendering = createGenerationCache<Extract<OgImageResult, { bytes: Uint8Array }>>(24)
  let engineRevision: Promise<string> | undefined
  const running = new Set<Promise<void>>()

  async function renderInSlot(render: () => Promise<Uint8Array>, signal: AbortSignal) {
    while (running.size >= 4) {
      signal.throwIfAborted()
      await Promise.race(running.values())
    }
    signal.throwIfAborted()
    const pending = render()
    const finished = pending.then(
      () => undefined,
      () => undefined,
    )
    running.add(finished)
    try {
      return await pending
    } finally {
      running.delete(finished)
    }
  }

  async function register(
    image: GeneratedImage,
    card: OgCardInput,
    assets: readonly OgRenderAsset[] = [],
  ): Promise<OgImageEntry> {
    dimensions(image.width, image.height)
    const template = image.generate
    const renderer = image.renderer ?? defaultOgRenderer
    const templateDefinition = lookup(options.templates, template)
    const rendererDefinition = lookup(options.renderers, renderer)
    const supportsRuntime = template === defaultOgTemplate && renderer === defaultOgRenderer
    const { document, props } = supportsRuntime
      ? ogDocumentationInput(card, image.props ?? {})
      : { document: card, props: image.props ?? {} }
    const defaultFonts =
      renderer === defaultOgRenderer
        ? await ogFallbackFonts(
            root,
            [
              document.siteName,
              document.title,
              document.description,
              document.category,
              ...Object.values(document.context),
              canonicalJson(props),
            ].join(" "),
            ogLanguage(document),
          )
        : []
    const declaredPaths = new Set(ogAssetPaths(props))
    const usedAssets = supportsRuntime
      ? assets.filter(({ path }) => declaredPaths.has(path))
      : assets
    if (
      !defaultFonts &&
      !usedAssets.some(({ path }) => Array.isArray(props.fonts) && props.fonts.includes(path))
    )
      throw new DocsError(
        "DOCS_OG_FONT_MISSING",
        "Install a Noto Sans CJK font package or configure a local font for the Open Graph image.",
      )
    const candidates = [...usedAssets, ...(defaultFonts ?? [])]
    if (
      candidates.length > maxAssets ||
      candidates.reduce((size, asset) => size + asset.bytes.byteLength, 0) > maxAssetBytes
    ) {
      throw new DocsError(
        "DOCS_OG_ASSET_LIMIT",
        "An Open Graph image may use at most 64 local assets and 8 MiB of asset data.",
      )
    }
    const dependencies = candidates.map(({ path, bytes }) => {
      const revision = digest(bytes)
      if (!bytesByRevision.has(revision)) bytesByRevision.set(revision, Uint8Array.from(bytes))
      return { path, revision }
    })
    const implementation =
      template === defaultOgTemplate
        ? defaultOgTemplateRevision
        : (templateDefinition?.revision ?? "unversioned")
    const engine =
      renderer === defaultOgRenderer
        ? await (engineRevision ??= ogEngineRevision(root))
        : (rendererDefinition?.revision ?? "unversioned")
    const plan: GenerationPlan = {
      generator: "open-graph",
      revision: { implementation, environment: engine },
      inputs: dependencies.map(({ path, revision }) => ({ source: path, revision })),
      target: {
        template,
        renderer,
        format: "png",
        title: document.title,
        description: document.description ?? null,
        category: document.category ?? null,
        siteName: document.siteName,
        context: document.context,
        props,
        width: image.width,
        height: image.height,
      },
    }
    const revision = digest(canonicalJson(plan))
    const job = {
      revision,
      template,
      renderer,
      document,
      props,
      width: image.width,
      height: image.height,
      assets: dependencies,
    }
    const path = `resource-assets/metadata/og/${digest(canonicalJson([revision, image.fallback ?? null, image.failure ?? null]))}.png`
    const entry: OgImageEntry = {
      path,
      supportsRuntime,
      image: {
        url: "/" + path,
        width: image.width,
        height: image.height,
        alt: image.alt,
        type: pngType,
      },
      job,
      fallback: image.fallback,
      failure: image.failure,
      mode: image.mode,
    }
    entries.set(path, entry)
    return entry
  }

  async function render(path: string, signal?: AbortSignal): Promise<OgImageResult | undefined> {
    const entry = pathPattern.test(path) && entries.get(path)
    if (!entry) return
    const key = entry.job.revision
    let generated = false
    try {
      const result = await rendering.run(
        key,
        async (sharedSignal) => {
          generated = true
          const { job } = entry
          const previous = await options.cache?.read(key).catch((error) => {
            options.onDiagnostic?.({
              code: "DOCS_OG_CACHE_READ",
              path,
              message: renderError(error),
            })
            return undefined
          })
          if (previous && isPng(previous, job.width, job.height)) {
            return {
              bytes: previous,
              width: job.width,
              height: job.height,
              type: pngType,
              cache: "disk",
            }
          }
          const template =
            job.template === defaultOgTemplate
              ? renderDocumentationCard
              : lookup(options.templates, job.template)?.render
          const renderer =
            job.renderer === defaultOgRenderer
              ? renderOgWithTakumi.bind(null, root)
              : lookup(options.renderers, job.renderer)?.render
          if (!template || !renderer)
            throw new DocsError(
              "DOCS_OG_UNKNOWN_GENERATOR",
              `Unknown Open Graph template or renderer: ${job.template} / ${job.renderer}.`,
            )
          const renderSignal = AbortSignal.any([sharedSignal, AbortSignal.timeout(5_000)])
          const assets = job.assets.map(({ path, revision }) => {
            const bytes = bytesByRevision.get(revision)
            if (!bytes)
              throw new DocsError(
                "DOCS_OG_ASSET_MISSING",
                `Open Graph asset is unavailable: ${path}.`,
              )
            return { path, bytes: Uint8Array.from(bytes) }
          })
          const input: OgRenderInput = {
            document: job.document,
            props: job.props,
            width: job.width,
            height: job.height,
            assets,
            signal: renderSignal,
          }
          let rejectOnTimeout: () => void
          const expired = new Promise<never>((_, reject) => {
            rejectOnTimeout = () => reject(renderSignal.reason)
            renderSignal.addEventListener("abort", rejectOnTimeout, { once: true })
          })
          const generation = renderInSlot(async () => {
            const node = await template(input)
            renderSignal.throwIfAborted()
            return renderer({ ...input, node })
          }, renderSignal)
          const bytes = await Promise.race([expired, generation]).finally(() =>
            renderSignal.removeEventListener("abort", rejectOnTimeout),
          )
          if (!(bytes instanceof Uint8Array) || !isPng(bytes, job.width, job.height)) {
            throw new DocsError(
              "DOCS_OG_INVALID_PNG",
              "The Open Graph renderer must return a valid PNG of the requested dimensions within 4 MiB.",
            )
          }
          await options.cache?.write(key, bytes).catch((error) => {
            options.onDiagnostic?.({
              code: "DOCS_OG_CACHE_WRITE",
              path,
              message: renderError(error),
            })
          })
          return { bytes, width: job.width, height: job.height, type: pngType, cache: "generated" }
        },
        signal,
      )
      return generated ? result : { ...result, cache: "memory" }
    } catch (error) {
      signal?.throwIfAborted()
      const message = renderError(error)
      options.onDiagnostic?.({ code: "DOCS_OG_GENERATION", path, message })
      if (entry.failure === "error") throw error
      return { fallback: entry.fallback, error: message }
    }
  }

  return {
    register,
    render,
    entries: () => [...entries.values()],
    stats: rendering.stats,
    manifest(paths?: ReadonlySet<string>): OgImagesManifest {
      const selected = [...entries.values()].filter((entry) => !paths || paths.has(entry.path))
      const revisions = [
        ...new Set(selected.flatMap((entry) => entry.job.assets.map((asset) => asset.revision))),
      ].sort()
      return {
        entries: selected.sort((a, b) => a.path.localeCompare(b.path)),
        assets: revisions.map((revision) => ({
          revision,
          base64: Buffer.from(bytesByRevision.get(revision)!).toString("base64"),
        })),
      }
    },
  }
}

async function cacheDirectory(root: string) {
  let directory = await realpath(root)
  for (const part of [".docs-sdk", "cache", "og"]) {
    directory = join(directory, part)
    await mkdir(directory).catch((error) => {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
    })
    if (!(await lstat(directory)).isDirectory())
      throw new Error("Open Graph cache path is not a directory.")
  }
  return directory
}

/** A disposable build or server cache. Public access still requires the current publication's image allowlist. */
export function createOgFileCache(root: string): OgImageCache {
  let storage: Promise<string> | undefined
  const directory = () => (storage ??= cacheDirectory(root))
  return {
    async read(key) {
      if (!/^[a-f0-9]{64}$/.test(key)) return
      try {
        const file = join(await directory(), key + ".png")
        const info = await lstat(file)
        if (info.isFile() && info.size <= maxImageBytes) return await readFile(file)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error
      }
    },
    async write(key, bytes) {
      if (!/^[a-f0-9]{64}$/.test(key) || bytes.byteLength > maxImageBytes) return
      const location = await directory()
      const temporary = join(location, `.${randomUUID()}.tmp`)
      try {
        await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 })
        await rename(temporary, join(location, key + ".png"))
      } finally {
        await rm(temporary, { force: true })
      }
    },
  }
}

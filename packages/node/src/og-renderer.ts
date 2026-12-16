import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import type { OgNode, OgRenderInput } from "@docs-sdk-dev/core"
import { DocsError } from "@docs-sdk-dev/core"
import { isOgFallbackFont, ogLanguage } from "./og-fonts.js"

const engineName = "@takumi-rs/core"
export const defaultOgTemplate = "documentation"
export const defaultOgRenderer = "takumi"
export const defaultOgTemplateRevision = "docs-sdk/og/documentation/1"

type Renderer = {
  render(
    node: OgNode,
    options: {
      width: number
      height: number
      format: "png"
      lang?: string
      fonts?: { name: string; data: Uint8Array }[]
      fontFamilies?: string[]
      images?: { src: string; data: Uint8Array }[]
    },
  ): Promise<Uint8Array>
}
type Takumi = { Renderer: new () => Renderer }

function engineFile(root: string) {
  const lookup = createRequire(join(root, "package.json"))
  try {
    return lookup.resolve(engineName)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "MODULE_NOT_FOUND") throw error
  }
}

export async function ogEngineRevision(root: string) {
  const file = engineFile(root)
  if (!file) return "takumi:missing"
  const manifest = JSON.parse(
    await readFile(join(dirname(file), "..", "package.json"), "utf8"),
  ) as { version: string }
  return `takumi:${manifest.version}`
}

const renderers = new Map<string, Promise<Renderer>>()

function loadRenderer(root: string) {
  const file = engineFile(root)
  if (!file)
    throw new DocsError(
      "DOCS_OG_ENGINE_MISSING",
      `Install ${engineName} to generate Open Graph images with the default renderer.`,
    )
  let renderer = renderers.get(file)
  if (!renderer) {
    renderer = Promise.resolve()
      .then(() => {
        const module = createRequire(join(root, "package.json"))(engineName) as Takumi
        return new module.Renderer()
      })
      .catch((error) => {
        renderers.delete(file)
        throw error
      })
    renderers.set(file, renderer)
  }
  return renderer
}

export function ogAssetPaths(props: OgRenderInput["props"] = {}) {
  const logo = typeof props.logo === "string" ? [props.logo] : []
  const paths = [props.fonts, props.assets].flatMap((values) =>
    Array.isArray(values) ? values.filter((value) => typeof value === "string") : [],
  )
  return [...new Set([...logo, ...paths])]
}

const text = (value: string, style: NonNullable<OgNode["style"]>): OgNode => ({
  type: "text",
  text: value,
  style,
})
const box = (style: NonNullable<OgNode["style"]>, ...children: OgNode[]): OgNode => ({
  type: "container",
  style: { display: "flex", ...style },
  children,
})

function cleanText(value: string | undefined, limit: number) {
  const normalized = value?.replace(/[\n\r\t ]+/g, " ").trim() ?? ""
  if (normalized.length <= limit) return normalized
  let end = 0
  for (const { index, segment } of new Intl.Segmenter().segment(normalized)) {
    if (index + segment.length > limit - 1) break
    end = index + segment.length
  }
  return normalized.slice(0, end).trimEnd() + "…"
}

function themeColor(value: unknown, defaultColor: string) {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value : defaultColor
}

const defaults = {
  color: "#1c2d23",
  secondaryColor: "#45534a",
  background: "#f5f3e9",
  accent: "#315743",
}

export function ogDocumentationInput(
  document: OgRenderInput["document"],
  props: OgRenderInput["props"],
) {
  const locale = ogLanguage(document)
  const { product, version } = document.context
  return {
    document: {
      title: cleanText(document.title, 148),
      description: cleanText(document.description, 205),
      category: cleanText(document.category, 42),
      siteName: cleanText(document.siteName, 54),
      context: {
        ...(locale && { locale }),
        ...(product && { product }),
        ...(version && { version }),
      },
    },
    props: {
      color: themeColor(props.color, defaults.color),
      secondaryColor: themeColor(props.secondaryColor, defaults.secondaryColor),
      background: themeColor(props.background, defaults.background),
      accent: themeColor(props.accent, defaults.accent),
      ...(typeof props.logo === "string" && { logo: props.logo }),
      ...(Array.isArray(props.fonts) && {
        fonts: props.fonts.filter((value) => typeof value === "string"),
      }),
    },
  }
}

export function renderDocumentationCard({
  document,
  props,
  width,
  height,
  assets,
}: OgRenderInput): OgNode {
  const lang = ogLanguage(document)
  const sx = Math.min(width / 1200, height / 630)
  const px = (value: number) => Math.round(value * sx)
  const pad = px(66)
  const ink = themeColor(props.color, defaults.color)
  const secondary = themeColor(props.secondaryColor, defaults.secondaryColor)
  const paper = themeColor(props.background, defaults.background)
  const accent = themeColor(props.accent, defaults.accent)
  const logo =
    typeof props.logo === "string" && assets.some((asset) => asset.path === props.logo)
      ? props.logo
      : undefined
  const name = cleanText(document.siteName, 54)
  const title = cleanText(document.title, 148)
  const description = cleanText(document.description, 205)
  const category = cleanText(document.category, 42)
  const context = cleanText(
    [document.context.product, document.context.version, lang].filter(Boolean).join(" / "),
    72,
  )
  const titleSize = px(title.length > 90 ? 48 : title.length > 52 ? 58 : 69)
  const logoNode: OgNode = logo
    ? { type: "image", src: logo, style: { width: px(34), height: px(34), objectFit: "contain" } }
    : box({ width: px(7), height: px(25), backgroundColor: accent })
  return box(
    {
      width,
      height,
      backgroundColor: paper,
      color: ink,
      flexDirection: "column",
      padding: pad,
      overflow: "hidden",
      justifyContent: "space-between",
    },
    box(
      {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingBottom: px(18),
        borderBottom: `${Math.max(1, px(1))}px solid ${accent}`,
      },
      box(
        { flexDirection: "row", alignItems: "center", gap: px(14), maxWidth: "64%" },
        logoNode,
        text(name, { fontSize: px(23), fontWeight: 700, lineClamp: 1 }),
      ),
      ...(context
        ? [
            text(context, {
              fontSize: px(17),
              color: secondary,
              lineClamp: 1,
              maxWidth: "32%",
              textAlign: "right",
            }),
          ]
        : []),
    ),
    box(
      {
        flexDirection: "column",
        gap: px(18),
        justifyContent: "center",
        overflow: "hidden",
        flexGrow: 1,
        flexShrink: 1,
        paddingTop: px(18),
        paddingBottom: px(18),
      },
      ...(category
        ? [text(category, { fontSize: px(18), fontWeight: 650, color: accent, lineClamp: 1 })]
        : []),
      text(title, {
        fontSize: titleSize,
        fontWeight: 750,
        letterSpacing: -px(2),
        lineHeight: 1.04,
        lineClamp: 3,
        overflowWrap: "anywhere",
        maxWidth: "98%",
      }),
      ...(description
        ? [
            text(description, {
              fontSize: px(25),
              lineHeight: 1.35,
              lineClamp: 2,
              maxWidth: "87%",
              color: secondary,
              overflowWrap: "anywhere",
            }),
          ]
        : []),
    ),
    box({ width: px(75), height: Math.max(1, px(4)), backgroundColor: accent }),
  )
}

export async function renderOgWithTakumi(root: string, input: OgRenderInput & { node: OgNode }) {
  const fontPaths = new Set(Array.isArray(input.props.fonts) ? input.props.fonts : [])
  const fonts: { name: string; data: Uint8Array }[] = []
  const images: { src: string; data: Uint8Array }[] = []
  for (const asset of input.assets) {
    if (fontPaths.has(asset.path) || isOgFallbackFont(asset.path)) {
      fonts.push({
        name: isOgFallbackFont(asset.path) ? asset.path : "Docs Brand",
        data: asset.bytes,
      })
    } else images.push({ src: asset.path, data: asset.bytes })
  }
  input.signal.throwIfAborted()
  const renderer = await loadRenderer(root)
  return renderer.render(input.node, {
    width: input.width,
    height: input.height,
    format: "png",
    lang: ogLanguage(input.document),
    fonts,
    images,
    ...(fonts.some((font) => font.name === "Docs Brand") && {
      fontFamilies: [
        "Docs Brand",
        "Geist",
        ...fonts.filter((font) => font.name !== "Docs Brand").map((font) => font.name),
      ],
    }),
  })
}

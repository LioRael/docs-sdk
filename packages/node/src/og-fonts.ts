import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import type { OgCardInput, OgRenderAsset } from "@docs-sdk-dev/core"

const cjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f]/u
const fontPrefix = "@fontsource-variable/noto-sans-"
const subsetPrefix = "@noto/"
type Range = [number, number]
type Subset = { path: string; source: string; ranges: Range[] }

const catalog = new Map<string, Promise<Subset[]>>()
const fontFiles = new Map<string, Promise<Uint8Array>>()

function loadCatalog(root: string, language: string) {
  const lookup = createRequire(join(root, "package.json"))
  let path: string
  try {
    path = lookup.resolve(fontPrefix + language + "/unicode.json")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "MODULE_NOT_FOUND") return
    throw error
  }
  const cached = catalog.get(path)
  if (cached) return cached
  const loaded = readFile(path, "utf8").then((text) => {
    const files = JSON.parse(text) as Record<string, string>
    return Object.entries(files).map(([key, unicode]) => {
      const subset = key.replace(/^\[(\d+)\]$/, "$1")
      const filename = `noto-sans-${language}-${subset}-wght-normal.woff2`
      return {
        path: subsetPrefix + language + "/" + filename,
        source: join(dirname(path), "files", filename),
        ranges: unicode.split(",").map((value): Range => {
          const [start, end = start] = value.trim().slice(2).split("-")
          return [Number.parseInt(start!, 16), Number.parseInt(end!, 16)]
        }),
      }
    })
  })
  catalog.set(path, loaded)
  return loaded
}

function loadFont(file: string) {
  const cached = fontFiles.get(file)
  if (cached) return cached
  const loaded = readFile(file)
  fontFiles.set(file, loaded)
  return loaded
}

export function ogLanguage(document: OgCardInput) {
  const locale = document.locale ?? document.context.locale ?? document.context.language
  try {
    return locale && new Intl.Locale(locale).toString()
  } catch {
    return
  }
}

export async function ogFallbackFonts(
  root: string,
  text: string,
  language?: string,
): Promise<OgRenderAsset[] | undefined> {
  const points = [
    ...new Set(Array.from(text, (glyph) => (cjk.test(glyph) ? glyph.codePointAt(0)! : undefined))),
  ].filter((point) => point !== undefined)
  if (!points.length) return []
  const locale = language?.toLowerCase() ?? ""
  const baseLocale = locale.split("-", 1)[0]
  const variant =
    baseLocale === "ja" || (!locale && /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text))
      ? "jp"
      : baseLocale === "ko" || (!locale && /\p{Script=Hangul}/u.test(text))
        ? "kr"
        : /^zh-(?:hant|tw|hk|mo)/.test(locale)
          ? "tc"
          : "sc"
  const subsets =
    (await loadCatalog(root, variant)) ??
    (variant === "sc" ? undefined : await loadCatalog(root, "sc"))
  if (!subsets) return
  return Promise.all(
    subsets
      .filter((subset) =>
        points.some((point) =>
          subset.ranges.some(([start, end]) => start <= point && point <= end),
        ),
      )
      .map(async ({ path, source }) => ({ path, bytes: await loadFont(source) })),
  )
}

export const isOgFallbackFont = (path: string) => path.startsWith(subsetPrefix)

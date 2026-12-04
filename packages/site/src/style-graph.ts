import { browserslistToTargets, transform } from "lightningcss"
import { staticChunkClosure, type StaticChunk } from "./chunk-closure.js"

// Match Vite's default browser baseline for SDK-generated CSS.
const targets = browserslistToTargets([
  "chrome 111",
  "edge 111",
  "firefox 114",
  "safari 16.4",
  "ios_saf 16.4",
])

export function compileGeneratedStyle(source: string): string {
  return transform({
    filename: "docs.css",
    code: Buffer.from(source),
    minify: true,
    targets,
  }).code.toString()
}

export function comparableFeatureStyle(source: string): string {
  // Vite and Lightning CSS may serialize legacy Safari fallbacks differently.
  return compileGeneratedStyle(source).replaceAll(
    /(?<=[{;])-webkit-text-decoration(?:-skip-ink)?:[^;}]+;?/g,
    "",
  )
}

type RendererChunk = StaticChunk & { isEntry?: boolean; dynamicImports?: readonly string[] }

export function rendererStylePlan(
  manifest: Readonly<Record<string, RendererChunk>>,
  nativePages: readonly string[],
) {
  const routes = new Set(nativePages)
  function styles(entries: readonly string[], excluded: ReadonlySet<string>) {
    // Native views are selected by the compiled document. Other dynamic SSR imports may
    // come from arbitrary theme or extension code, so leave them with the owning entry.
    return staticChunkClosure(entries, manifest, {
      exclude: excluded,
      dynamicImports: (key) => manifest[key]?.dynamicImports,
    }).css
  }
  const shell = styles(
    Object.keys(manifest).filter((key) => manifest[key]!.isEntry),
    routes,
  )
  const shared = new Set(shell)
  const native = Object.fromEntries(
    nativePages.flatMap((entry) => {
      const css = styles([entry], new Set()).filter((file) => !shared.has(file))
      return css.length ? [[entry, css]] : []
    }),
  )
  return { shell, native }
}

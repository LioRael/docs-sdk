import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { DocsError, type Document } from "@docs-sdk-dev/core"
import solid from "@solidjs/vite-plugin"
import { build, type Manifest, type Plugin } from "vite"

type Assets = { script: string; styles: string[] }
type Render = (document: Document, documents: Document[], revision: string, assets: Assets) => string

const virtualExamples = "virtual:docs-examples"

/**
 * Bundle exactly the examples that documents declare, each as its own on-demand chunk. Paths are project-relative;
 * the client maps an example's declared source to its loader.
 */
function examplesPlugin(examples: readonly string[]): Plugin {
  for (const file of examples) {
    if (file.startsWith("/") || file.split("/").includes("..") || !/\.[jt]sx?$/.test(file))
      throw new DocsError("DOCS_EXAMPLE_INVALID", "Examples must be project-relative JavaScript or TypeScript modules.", { source: file })
  }
  const resolved = "\0" + virtualExamples
  return {
    name: "docs-sdk-examples",
    resolveId: source => source === virtualExamples ? resolved : undefined,
    load: id => id === resolved ? `export default {${[...new Set(examples)].sort()
      .map(file => `${JSON.stringify(file)}: () => import(${JSON.stringify("/" + file)})`).join(",\n")}}` : undefined,
  }
}

export async function buildSite(root: string, stage: string, css?: string, examples: readonly string[] = []) {
  const server = join(stage, "server")
  const output = join(stage, "public")
  const renderer = fileURLToPath(new URL("../assets/render.tsx", import.meta.url))
  const client = fileURLToPath(new URL("../assets/client.tsx", import.meta.url))
  const common = { root, configFile: false as const, logLevel: "silent" as const, publicDir: false as const }
  await build({ ...common, plugins: [solid()], build: {
    outDir: server, ssr: renderer, minify: false,
  } })
  const { htmlPage }: { htmlPage: Render } = await import(pathToFileURL(join(server, "render.js")).href)
  await build({ ...common, plugins: [solid(), examplesPlugin(examples)], build: {
    outDir: output, manifest: true, rolldownOptions: { input: client },
  } })
  const manifest: Manifest = JSON.parse(await readFile(join(output, ".vite/manifest.json"), "utf8"))
  const entry = Object.values(manifest).find(chunk => chunk.isEntry)
  if (!entry) throw new Error("Missing Solid client entry in the Vite manifest.")

  const styles = css ?? await readFile(new URL("../assets/style.css", import.meta.url), "utf8")
  const hash = createHash("sha256").update(styles).digest("hex").slice(0, 12)
  const style = `/assets/docs-${hash}.css`
  await writeFile(join(output, style), styles)
  const built = new Set(Object.entries(manifest).filter(([, chunk]) => chunk.isDynamicEntry).map(([file]) => file))
  return { render: htmlPage, assets: { script: "/" + entry.file, styles: [style] }, examples: built }
}

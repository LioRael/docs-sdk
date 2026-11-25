import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import type { Document } from "@docs-sdk-dev/core"
import solid from "@solidjs/vite-plugin"
import { build, type Manifest } from "vite"

type Assets = { script: string; styles: string[] }
type Render = (document: Document, documents: Document[], revision: string, assets: Assets) => string

export async function buildSite(root: string, stage: string, css?: string) {
  const server = join(stage, "server")
  const output = join(stage, "public")
  const renderer = fileURLToPath(new URL("../assets/render.tsx", import.meta.url))
  const client = fileURLToPath(new URL("../assets/client.tsx", import.meta.url))
  const common = { root, configFile: false as const, logLevel: "silent" as const, publicDir: false as const }
  await build({ ...common, plugins: [solid()], build: {
    outDir: server, ssr: renderer, minify: false,
  } })
  const { htmlPage }: { htmlPage: Render } = await import(pathToFileURL(join(server, "render.js")).href)
  await build({ ...common, plugins: [solid()], build: {
    outDir: output, manifest: true, rolldownOptions: { input: client },
  } })
  const manifest: Manifest = JSON.parse(await readFile(join(output, ".vite/manifest.json"), "utf8"))
  const entry = Object.values(manifest).find(chunk => chunk.isEntry)
  if (!entry) throw new Error("Missing Solid client entry in the Vite manifest.")

  const styles = css ?? await readFile(new URL("../assets/style.css", import.meta.url), "utf8")
  const hash = createHash("sha256").update(styles).digest("hex").slice(0, 12)
  const style = `/assets/docs-${hash}.css`
  await writeFile(join(output, style), styles)
  const examples = new Set(Object.entries(manifest).filter(([, chunk]) => chunk.isDynamicEntry).map(([file]) => file))
  return { render: htmlPage, assets: { script: "/" + entry.file, styles: [style] }, examples }
}

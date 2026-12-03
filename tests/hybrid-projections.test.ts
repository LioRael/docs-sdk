import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import type { Manifest } from "@docs-sdk-dev/core/reader"

test("changing a renderer dependency changes HTML while Reader, search, semantic shards and LLM text retain their published bytes", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/hybrid-projection-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await mkdir(resolve(root, "site"))
  await writeFile(
    resolve(root, "content/pages/guide/start.mdx"),
    '# Manual\n\n## Install\n\n<Callout type="info">\n\nUse **the command**.\n\n</Callout>\n',
  )
  const text = (path: string) => readFile(resolve(root, "dist/site", path), "utf8")
  async function outputs() {
    const manifest: Manifest = JSON.parse(await text("manifest.json"))
    const document = manifest.documents[0]!
    const paths = [
      document.markdown,
      ...document.sections.map((section) => section.markdown),
      "llms.txt",
      "llms-full.txt",
      manifest.search!.path,
      ...Object.values(manifest.semantic!.shards).map((shard) => shard.path),
    ]
    return {
      document,
      semantic: manifest.semantic,
      search: manifest.search,
      portable: await Promise.all(paths.map(text)),
    }
  }
  await buildSite(root)
  const original = await outputs()
  const helper = resolve(root, "site/appearance.ts")
  await writeFile(helper, 'export const appearance = "one"')
  await writeFile(
    resolve(root, "site/theme.tsx"),
    [
      'import { defineTheme } from "@docs-sdk-dev/solid/theme"',
      'import { appearance } from "./appearance"',
      "export default defineTheme({ renderers: { callout: p => <aside data-appearance={appearance}>{p.renderDefault()}</aside> } })",
    ].join("\n"),
  )
  await buildSite(root)
  assert.match(await text("guide/start/index.html"), /data-appearance="one"/)
  assert.deepEqual(await outputs(), original)
  await writeFile(helper, 'export const appearance = "two"')
  await buildSite(root)
  assert.match(await text("guide/start/index.html"), /data-appearance="two"/)
  assert.deepEqual(await outputs(), original)
})

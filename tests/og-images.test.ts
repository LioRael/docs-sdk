import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import test from "node:test"
import { defineOgRenderer, defineOgTemplate } from "@docs-sdk-dev/core"
import type { GeneratedImage } from "@docs-sdk-dev/core/metadata"
import { createOgFileCache, createOgImages } from "@docs-sdk-dev/node/internal/og-images"

const root = fileURLToPath(new URL("../apps/web", import.meta.url))
const image: GeneratedImage = {
  generate: "documentation",
  width: 1200,
  height: 630,
  alt: "Documentation preview",
}
const document = {
  title: "Publishing Open Graph images",
  category: "Site",
  description: "Social previews, search engine metadata and public documentation.",
  siteName: "Docs SDK",
  context: { version: "v1" },
}

test("OG renders default Latin and CJK cards with the published dimensions", async () => {
  const og = createOgImages({ root })
  const latin = await og.register(image, document)
  const localized = await og.register(image, {
    ...document,
    title: "一个很长的标题：文档站点如何生成适用于不同语言和版本的社交预览图片",
    description: "将公开文档发布到静态站点，保留真实的文档标题、描述和索引策略。",
    context: { locale: "zh-CN", version: "v2" },
  })
  assert(latin.supportsRuntime)
  const lookup = createRequire(join(root, "package.json"))
  assert.equal(lookup.cache[lookup.resolve("@takumi-rs/core")], undefined)
  const equivalent = await og.register(
    { ...image, alt: "Different alt", props: { irrelevant: true } },
    {
      ...document,
      context: { ...document.context, unused: "value" },
    },
  )
  assert.equal(equivalent.path, latin.path)
  assert.notEqual(latin.path, localized.path)
  const restored = createOgImages({ root, manifest: og.manifest(new Set([localized.path])) })
  assert.equal(await restored.render(latin.path), undefined)
  assert(og.manifest().assets.length > 0, "CJK selects local Noto subsets")
  for (const [images, path] of [
    [og, latin.path],
    [restored, localized.path],
  ] as const) {
    const result = await images.render(path)
    assert(result && "bytes" in result, JSON.stringify(result))
    const png = Buffer.from(result.bytes)
    assert.equal(png.toString("ascii", 12, 16), "IHDR")
    assert.equal(png.readUInt32BE(16), 1200)
    assert.equal(png.readUInt32BE(20), 630)
    assert.equal(result.type, "image/png")
  }
})

test("OG coalesces renders and reuses content across publications with precise asset and revision keys", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "docs-sdk-og-"))
  try {
    const png = await readFile(join(root, "content", "og.png"))

    const unavailable = createOgImages({ root: temporary })
    const fallback = { url: "https://docs.example/fallback.png" }
    const unavailableEntry = await unavailable.register({ ...image, fallback }, document)
    assert.deepEqual(await unavailable.render(unavailableEntry.path), {
      fallback,
      error: "Install @takumi-rs/core to generate Open Graph images with the default renderer.",
    })

    let executions = 0
    const customImage = { ...image, generate: "custom-template", renderer: "custom-renderer" }
    const template = defineOgTemplate({
      id: "custom-template",
      revision: "1",
      render: (input) => ({ type: "text", text: input.document.title }),
    })
    const renderer = defineOgRenderer({
      id: "custom-renderer",
      revision: "1",
      render(input) {
        assert.equal(input.node.type, "text")
        assert.deepEqual(input.assets[0]?.bytes, new Uint8Array([1]))
        executions++
        return png
      },
    })
    const options = { root: temporary, templates: [template], renderers: [renderer] }
    const assets = [{ path: "./logo.png", bytes: new Uint8Array([1]) }]
    const og = createOgImages({ ...options, cache: createOgFileCache(temporary) })
    const entry = await og.register(customImage, document, assets)
    assert.equal(entry.supportsRuntime, false)
    const results = await Promise.all([og.render(entry.path), og.render(entry.path)])
    assert.deepEqual(results.map((result) => result && "cache" in result && result.cache).sort(), [
      "generated",
      "memory",
    ])
    assert.equal(executions, 1)
    assert.equal(og.stats().hits, 1)
    const rebuilt = createOgImages({ ...options, cache: createOgFileCache(temporary) })
    assert.equal((await rebuilt.register(customImage, document, assets)).path, entry.path)
    const disk = await rebuilt.render(entry.path)
    assert(disk && "cache" in disk && disk.cache === "disk")
    assert.equal(executions, 1)
    assert.notEqual(
      (await rebuilt.register(customImage, { ...document, title: "Updated" }, assets)).path,
      entry.path,
    )
    assert.notEqual(
      (
        await rebuilt.register(customImage, document, [
          { ...assets[0]!, bytes: new Uint8Array([0]) },
        ])
      ).path,
      entry.path,
    )
    assert.equal(
      await createOgImages({ cache: createOgFileCache(temporary) }).render(entry.path),
      undefined,
    )
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
})

test("OG handles missing generators, fallback, strict failure and unallowlisted paths", async () => {
  const diagnostics: string[] = []
  const og = createOgImages({ root, onDiagnostic: (finding) => diagnostics.push(finding.code) })
  const fallback = { url: "https://docs.example/og.png" }
  const invalid = await og.register({ ...image, generate: "missing", fallback }, document)
  assert.deepEqual(await og.render(invalid.path), {
    fallback,
    error: "Unknown Open Graph template or renderer: missing / takumi.",
  })
  const strict = await og.register({ ...image, generate: "missing", failure: "error" }, document)
  await assert.rejects(og.render(strict.path), /Unknown Open Graph template/)
  assert.equal(await og.render("resource-assets/metadata/og/" + "0".repeat(64) + ".png"), undefined)
  assert.deepEqual(diagnostics, ["DOCS_OG_GENERATION", "DOCS_OG_GENERATION"])
  await assert.rejects(og.register({ ...image, width: 9999 }, document), /dimensions/)
})

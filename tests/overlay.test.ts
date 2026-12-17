import assert from "node:assert/strict"
import test from "node:test"
import { createSemanticReader, type EntityVariant } from "@docs-sdk-dev/reader"
import {
  composeOverlays,
  type ContentBlock,
  type SlotOverlay,
} from "@docs-sdk-dev/reader/composition"

const view = { id: "in-product", document: "fragment:install", context: { version: "2" } }
const support: SlotOverlay = {
  owner: "support",
  entity: "fragment:team",
  priority: 1,
  slot: "example",
  upstreamFactRevision: "release-2",
  context: { version: "2" },
}
const product = { ...support, owner: "product", entity: "fragment:product", priority: 2 }
function source(revision = "release-2", nested?: string) {
  function fragment(id: string, blocks: ContentBlock[], factRevision: string) {
    const variant: EntityVariant = {
      context: {},
      variantId: id,
      revision: factRevision,
      factRevision,
      data: { schemaVersion: 1, blocks },
      provenance: [{ source: id.slice("fragment:".length) + ".md" }],
    }
    return { id, type: "fragment", variants: [variant] }
  }
  return createSemanticReader({
    schemaVersion: 1,
    relations: [],
    entities: [
      fragment(
        view.document,
        [{ type: "slot", name: "example", fallback: [{ type: "markdown", value: "upstream" }] }],
        revision,
      ),
      fragment(
        support.entity,
        nested
          ? [{ type: "include", target: "fragment:nested" }]
          : [{ type: "markdown", value: "support example" }],
        "team-1",
      ),
      ...(nested
        ? [fragment("fragment:nested", [{ type: "markdown", value: nested }], nested)]
        : []),
      fragment(product.entity, [{ type: "markdown", value: "product example" }], "product-2"),
    ],
  })
}

test("overlay precedence is deterministic, retains owners and materializes the selected source through a slot", () => {
  const reader = source()
  const applied = composeOverlays(view, [support, product], reader)
  assert.deepEqual(applied, composeOverlays(view, [product, support], reader))
  assert.equal(applied.status, "ready")
  assert.deepEqual(applied.content.blocks, [{ type: "markdown", value: "product example" }])
  assert.deepEqual(
    applied.receipt.slots.map((slot) => [slot.owner, slot.selected]),
    [
      ["product", true],
      ["support", false],
    ],
  )
  assert.deepEqual(
    applied.dependencies.map((dep) => dep.provenance[0]?.source),
    ["install.md", "product.md"],
  )
})

test("upstream drift, missing slots, explicit placement overrides, stale overlays and tied precedence block composition", () => {
  function reasons(overlays: SlotOverlay[], reader = source(), placement = view) {
    const applied = composeOverlays(placement, overlays, reader)
    assert.equal(applied.status, "blocked")
    return applied.diagnostics.map((item) => item.reason)
  }
  assert.deepEqual(reasons([support], source("release-3")), ["stale-upstream"])
  assert.deepEqual(reasons([{ ...support, slot: "removed" }]), ["missing-slot"])
  assert.deepEqual(reasons([{ ...support, factRevision: "team-0" }]), ["stale-overlay"])
  assert.deepEqual(reasons([support], source(), { ...view, context: { version: "3" } }), [
    "unsupported-context",
  ])
  assert.deepEqual(reasons([support, { ...product, priority: support.priority }]), [
    "equal-priority",
    "equal-priority",
  ])
  const applied = composeOverlays({ ...view, overrides: { example: [] } }, [support], source())
  assert.equal(applied.status, "blocked")
  assert.equal(applied.diagnostics[0]?.reason, "placement-conflict")
})

test("a consumer overlays an independently published team Markdown export and pins both installations", async (t) => {
  const { mkdtemp, mkdir, rm, writeFile } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const { publishDocumentation } = await import("@docs-sdk-dev/cli/dependency")
  const { discoverDocumentation } = await import("@docs-sdk-dev/reader/node")
  const { composePublishedOverlays } = await import("@docs-sdk-dev/reader/composition")
  const { captureDocumentationLock, verifyDocumentationLock } =
    await import("@docs-sdk-dev/linker/lock")
  const root = await mkdtemp(join(tmpdir(), "docs-public-overlay-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function release(name: string, version: string, markdown: string, template = false) {
    const project = join(root, "src", name)
    const installation = join(root, "node_modules", name)
    await mkdir(join(project, "content/pages/guide"), { recursive: true })
    await writeFile(join(project, "content/pages/guide/setup.md"), "# Setup\n\n" + markdown)
    const pkg = { name, version, type: "module" }
    await writeFile(join(project, "package.json"), JSON.stringify(pkg))
    if (template)
      await writeFile(
        join(project, "docs.config.ts"),
        `import { defineSource } from ${JSON.stringify(import.meta.resolve("@docs-sdk-dev/core/sources"))}
export default {sources:[defineSource({
      sourceId:"upstream", implementationRevision:"1", inputs:[], cache: { version: "1", inputs: "context" }, load(){return {facts:[{id:"fragment:upstream-guide",type:"fragment",provenance:[],
        data:{schemaVersion:1,blocks:[{type:"slot",name:"example",fallback:[{type:"markdown",value:"Official example"}]}]}}]}}
    })]}`,
      )
    const artifact = await publishDocumentation({
      root: project,
      output: join(installation, "docs"),
      exports: {
        setup: template ? { entity: "fragment:upstream-guide" } : { scope: "guide", id: "setup" },
      },
    })
    await writeFile(
      join(installation, "package.json"),
      JSON.stringify({
        ...pkg,
        docsSdk: {
          schemaVersion: 1,
          distribution: "embedded",
          inventoryRevision: artifact.inventoryRevision,
        },
      }),
    )
    const module = await discoverDocumentation(root, name, { projectRoot: root })
    assert.equal(module.status, "opened")
    const content = await module.readExport("setup")
    assert.equal(content.status, "exact")
    return content
  }
  const official = await release("upstream-kit", "1.0.0", "Official", true)
  assert.equal(official.kind, "entity")
  const team = await release("team-guide", "1.0.0", "Use the internal sandbox.")
  const overlay = {
    owner: "developer-support",
    slot: "example",
    priority: 1,
    upstreamFactRevision: official.value.factRevision!,
  }
  const view = { id: "in-app", context: {} }
  const first = composePublishedOverlays(view, official, [{ ...overlay, content: team }])
  assert.equal(first.status, "ready")
  assert.match(JSON.stringify(first.content.blocks), /Use the internal sandbox/)
  assert.deepEqual(
    first.receipt.publications?.map((p) => p.package),
    ["team-guide", "upstream-kit"],
  )
  const original = composePublishedOverlays(view, official, [])
  assert.equal(original.status, "ready")
  assert.match(JSON.stringify(original.content.blocks), /Official example/)
  const lock = await captureDocumentationLock(root, { overlays: { support: first.receipt } })
  assert.equal(lock.status, "locked")
  const revised = await release("team-guide", "1.1.0", "Use the internal sandbox.")
  const updated = composePublishedOverlays(view, official, [{ ...overlay, content: revised }])
  assert.equal(updated.status, "ready")
  assert.equal(
    (await verifyDocumentationLock(root, lock.lock, { overlays: { support: updated.receipt } }))
      .status,
    "stale",
  )
  const conflict = composePublishedOverlays(
    view,
    official,
    [{ ...overlay, content: revised }],
    [team],
  )
  assert.equal(conflict.status, "blocked")
  assert.equal(conflict.diagnostics[0]?.reason, "conflicting-publications")
})

test("a documentation lock detects a transitive include change under an unchanged overlay", async () => {
  const { captureDocumentationLock, verifyDocumentationLock } =
    await import("@docs-sdk-dev/linker/lock")
  const old = composeOverlays(view, [support], source("release-2", "First instructions"))
  const next = composeOverlays(view, [support], source("release-2", "Revised instructions"))
  assert.equal(old.status, "ready")
  assert.equal(next.status, "ready")
  assert.notDeepEqual(next.content.blocks, old.content.blocks)
  assert.deepEqual(next.receipt.slots, old.receipt.slots)
  const locked = await captureDocumentationLock(".", { overlays: { support: old.receipt } })
  assert.equal(locked.status, "locked")
  const saved = JSON.parse(JSON.stringify(locked.lock)) as typeof locked.lock
  const stable = await verifyDocumentationLock(".", saved, { overlays: { support: old.receipt } })
  assert.equal(stable.status, "verified")
  const changed = await verifyDocumentationLock(".", saved, { overlays: { support: next.receipt } })
  assert.equal(changed.status, "stale")
  assert.deepEqual(changed.fields, ["overlays"])
})

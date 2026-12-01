import assert from "node:assert/strict"
import test from "node:test"
import { createSemanticReader, type EntityVariant } from "@docs-sdk-dev/reader"
import { composeOverlays, type ContentBlock, type SlotOverlay } from "@docs-sdk-dev/reader/composition"

const view = { id: "in-product", document: "fragment:install", context: { version: "2" } }
const support: SlotOverlay = { owner: "support", entity: "fragment:team", priority: 1, slot: "example",
  upstreamFactRevision: "release-2", context: { version: "2" } }
const product = { ...support, owner: "product", entity: "fragment:product", priority: 2 }
function source(revision = "release-2") {
  function fragment(id: string, blocks: ContentBlock[], factRevision: string) {
    const variant: EntityVariant = { context: {}, variantId: id, revision: factRevision, factRevision,
      data: { schemaVersion: 1, blocks }, provenance: [{ source: id.slice("fragment:".length) + ".md" }] }
    return { id, type: "fragment", variants: [variant] }
  }
  return createSemanticReader({ schemaVersion: 1, relations: [], entities: [
    fragment(view.document, [{ type: "slot", name: "example", fallback: [{ type: "markdown", value: "upstream" }] }], revision),
    fragment(support.entity, [{ type: "markdown", value: "support example" }], "team-1"),
    fragment(product.entity, [{ type: "markdown", value: "product example" }], "product-2"),
  ] })
}

test("overlay precedence is deterministic, retains owners and materializes the selected source through a slot", () => {
  const reader = source()
  const applied = composeOverlays(view, [support, product], reader)
  assert.deepEqual(applied, composeOverlays(view, [product, support], reader))
  assert.equal(applied.status, "ready")
  assert.deepEqual(applied.content.blocks, [{ type: "markdown", value: "product example" }])
  assert.deepEqual(applied.receipt.slots.map(slot => [slot.owner, slot.selected]), [["product", true], ["support", false]])
  assert.deepEqual(applied.dependencies.map(dep => dep.provenance[0]?.source), ["install.md", "product.md"])
})

test("upstream drift, missing slots, explicit placement overrides, stale overlays and tied precedence block composition", () => {
  function reasons(overlays: SlotOverlay[], reader = source(), placement = view) {
    const applied = composeOverlays(placement, overlays, reader)
    assert.equal(applied.status, "blocked")
    return applied.diagnostics.map(item => item.reason)
  }
  assert.deepEqual(reasons([support], source("release-3")), ["stale-upstream"])
  assert.deepEqual(reasons([{ ...support, slot: "removed" }]), ["missing-slot"])
  assert.deepEqual(reasons([{ ...support, factRevision: "team-0" }]), ["stale-overlay"])
  assert.deepEqual(reasons([support], source(), { ...view, context: { version: "3" } }), ["unsupported-context"])
  assert.deepEqual(reasons([support, { ...product, priority: support.priority }]), ["equal-priority", "equal-priority"])
  const applied = composeOverlays({ ...view, overrides: { example: [] } }, [support], source())
  assert.equal(applied.status, "blocked")
  assert.equal(applied.diagnostics[0]?.reason, "placement-conflict")
})

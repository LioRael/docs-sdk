import test from "node:test"
import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { apply, inspect, plan } from "../packages/cli/src/templates.ts"
import { capture, loadProject, project } from "../packages/cli/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"

test("shared edit validates all outputs, rejects stale plans, writes once and republishes coherent artifacts", async () => {
  const source = process.cwd()
  await mkdir(resolve(source, ".docs-sdk"), { recursive: true })
  const fixture = await mkdtemp(resolve(source, ".docs-sdk/workflow-"))
  try {
    await Promise.all(["content", "site", "package.json", "bun.lock"].map(file => cp(resolve(source, file), resolve(fixture, file), { recursive: true })))
    await symlink(resolve(source, "node_modules"), resolve(fixture, "node_modules"), "dir")
    const details = await inspect(fixture, "components")
    const file = resolve(fixture, details.editable!.file)
    const original = await readFile(file, "utf8")
    const request = { schemaVersion: 1 as const, binding: "components", expectedSnapshot: details.snapshot,
      operation: { type: "section.move" as const, section: "props", before: "examples" } }
    const rejected = await plan(fixture, { ...request, operation: { ...request.operation, section: "missing" } })
    assert.equal(rejected.status, "invalid")
    const proposed = await plan(fixture, request)
    assert.equal(proposed.status, "ready", JSON.stringify(proposed))
    if (!("planId" in proposed) || !proposed.planId) throw new Error("Expected a saved plan")
    assert.equal(proposed.impact!.considered, 4)
    assert.equal(proposed.impact!.changed, 2)
    assert.equal(proposed.impact!.unchangedByReason["whole-page-replacement"], 1)
    assert.equal(proposed.impact!.unchangedByReason["entry-order-override"], 1)
    assert.equal(await readFile(file, "utf8"), original)
    const member = resolve(fixture, "content/notes/new-member.md")
    await writeFile(member, "Added after planning.")
    await assert.rejects(apply(fixture, proposed.planId), { code: "DOCS_PLAN_STALE" })
    await rm(member)
    const calls = await Promise.allSettled([apply(fixture, proposed.planId), apply(fixture, proposed.planId)])
    assert.equal(calls.filter(call => call.status === "fulfilled" && call.value.status === "applied").length, 1)
    assert.equal((await apply(fixture, proposed.planId)).status, "already_current")
    assert.deepEqual((JSON.parse(await readFile(file, "utf8"))).sections, JSON.parse(original).sections)
    const snapshot = await capture(fixture)
    await publish(fixture, snapshot, await project(snapshot, await loadProject(fixture, snapshot)).compile())
    const output = resolve(fixture, "dist/site")
    const manifest = JSON.parse(await readFile(resolve(output, "manifest.json"), "utf8")) as import("@docs-sdk-dev/core").Manifest
    for (const doc of manifest.documents) {
      const html = await readFile(resolve(output, "." + doc.route, "index.html"), "utf8")
      const markdown = await readFile(resolve(output, doc.markdown), "utf8")
      assert.ok(html.includes(manifest.buildRevision))
      const webIds = [...html.matchAll(/<section id="([^"]+)"/g)].map(match => match[1])
      assert.deepEqual(webIds, doc.sections.map(section => section.id))
      const headings = [...markdown.matchAll(/^## (.*)$/gm)].map(match => match[1])
      if (doc.mode === "template") assert.deepEqual(headings, doc.sections.flatMap(section => section.title ?? []))
      if (doc.mode === "replacement") assert.doesNotMatch(html, /data-docs-example/)
    }
    const { createSemanticLoader } = await import("@docs-sdk-dev/core/reader")
    const semantic = createSemanticLoader(manifest.semantic!, file => readFile(resolve(output, file), "utf8"))
    for (const doc of manifest.documents) {
      const entity = await semantic.resolve(`document:${doc.identity.scope}/${doc.identity.id}`, doc.identity.dimensions)
      assert.equal(entity.status, "exact", doc.key)
      assert.deepEqual((await semantic.relations(`document:${doc.identity.scope}/${doc.identity.id}`, { type: "contains", context: doc.identity.dimensions }))
        .map(relation => relation.target.split("#")[1]), doc.sections.map(section => section.id), "contains follows the published order")
    }
    const trace = await semantic.trace("section:components/disclosure#props", { version: "v1", locale: "fr" })
    assert.equal(trace.status, "exact")
    if (trace.status === "exact") assert.ok(trace.value.some(step => step.type === "prop"
      && step.provenance.some(item => item.source === "site/disclosure.tsx" && item.range)))
    const full = await semantic.loadAll()
    assert.equal(full.entities.length, manifest.semantic!.entities)
    assert.equal(full.relations.length, manifest.semantic!.relations)
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

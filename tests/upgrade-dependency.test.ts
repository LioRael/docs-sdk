import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import test from "node:test"
import ts from "typescript"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"
import type { Provenance } from "@docs-sdk-dev/reader"
import { reviewDocumentationUpgrade } from "@docs-sdk-dev/linker/upgrade"
import {
  compareTypeScriptDiagnostics,
  inspectTypeScriptUses,
} from "@docs-sdk-dev/typescript/upgrade"

test("review an installed TypeScript API change, stale documentation pin, failing example, and unchanged historical release", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-upgrade-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const name = "widgets"
  async function release(version: string, labelType: string, beforePin?: string) {
    const fromDirectory = join(root, version),
      library = join(fromDirectory, "node_modules", name)
    const page = join(library, "content/pages/guide")
    await mkdir(page, { recursive: true })
    await writeFile(join(fromDirectory, "package.json"), '{"private":true,"type":"module"}')
    const software = { name, version, type: "module", types: "./index.ts" }
    await writeFile(join(library, "package.json"), JSON.stringify(software))
    const extra = beforePin ? "  newOption?: boolean\n" : ""
    await writeFile(
      join(library, "index.ts"),
      `export interface Props {\n  label: ${labelType}\n  spare?: ${labelType}\n${extra}}\nexport function Button(props: Props) { return props.label }\n`,
    )
    const provider = import.meta.resolve("@docs-sdk-dev/typescript")
    await writeFile(
      join(library, "docs.config.ts"),
      `import { defineSource } from ${JSON.stringify(import.meta.resolve("@docs-sdk-dev/core/sources"))}

      import { extractComponent, componentEntities } from ${JSON.stringify(provider)}
      export default {sources:[defineSource({sourceId:"widgets", implementationRevision:"1", inputs:["index.ts"], cache: { version: "1", inputs: "context" }, async load({ read }) {
        const facts = await extractComponent(read, {source:"index.ts", export:"Button"})
        return {facts:componentEntities(facts, {id:"component:widgets/button"}).entities.filter(entity => entity.type !== "component")}
      }})]}`,
    )
    await writeFile(
      join(page, "usage.md"),
      `---\nreferences:\n  - object: prop:widgets/button#label\n${beforePin ? '    pin: {variant: "prop:widgets/button#label", domain: fact, version: 1, revision: "' + beforePin + '"}\n' : ""}---\n# Usage\n\nSupply a label.\n`,
    )
    await writeFile(join(page, "migration.md"), `# Migration\n\nUse a ${labelType} label.\n`)
    for (const locale of beforePin ? ["en"] : ["en", "zh"]) {
      await writeFile(
        join(page, locale + ".md"),
        `---\nid: localized\ndimensions:\n  locale: ${locale}\n---\n# Help\n\n${locale}\n`,
      )
    }
    const exports = {
      localHelp: { scope: "guide", id: "localized" },
      label: { entity: "prop:widgets/button#label" },
      spare: { entity: "prop:widgets/button#spare" },
      usage: { scope: "guide", id: "usage" },
      migration: { scope: "guide", id: "migration" },
      ...(beforePin
        ? {
            newOption: { entity: "prop:widgets/button#newOption" },
            newHelp: { scope: "guide", id: "localized" },
          }
        : { retiredHelp: { scope: "guide", id: "localized" } }),
    }
    const artifact = await publishDocumentation({
      root: library,
      output: join(root, "releases"),
      exports,
    })
    await mkdir(join(library, "docs"), { recursive: true })
    await cp(artifact.directory, join(library, "docs", artifact.inventoryRevision), {
      recursive: true,
    })
    await writeFile(
      join(library, "package.json"),
      JSON.stringify({
        ...software,
        docsSdk: {
          schemaVersion: 1,
          distribution: "embedded",
          inventoryRevision: artifact.inventoryRevision,
        },
      }),
    )
    const files = []
    for (const role of ["source", "example"] as const) {
      const path = join(fromDirectory, role + ".ts")
      await writeFile(path, 'import { Button } from "widgets"\nButton({ label: "text" })\n')
      files.push({ role, path })
    }
    const program = ts.createProgram(
      files.map((file) => file.path),
      {
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        types: [],
        module: ts.ModuleKind.NodeNext,
        moduleResolution: ts.ModuleResolutionKind.NodeNext,
      },
    )
    return { fromDirectory, version, inventoryRevision: artifact.inventoryRevision, files, program }
  }
  const before = await release("1.0.0", "string")
  const historical = await discoverDocumentation(before.fromDirectory, name)
  assert.equal(historical.status, "opened")
  const original = await historical.readExport("label")
  assert.equal(original.status, "exact")
  assert.equal(original.kind, "entity")
  const after = await release("2.0.0", "number", original.value.factRevision!)
  const report = await reviewDocumentationUpgrade({
    software: name,
    before,
    after,
    migrationExport: "migration",
    async inspect({ directory, publication, context }) {
      const facts: Record<string, Provenance[]> = {}
      for (const name of Object.keys(publication.exports)) {
        const fact = await publication.readExport(name, context)
        if (fact.status === "exact" && fact.kind === "entity") facts[name] = fact.value.provenance
      }
      return inspectTypeScriptUses(before.program, {
        packageDirectory: directory,
        files: before.files,
        facts,
      })
    },
  })
  assert.deepEqual(report.removedEditions, [{ name: "localHelp", context: { locale: "zh" } }])
  for (const [name, reason] of [
    ["retiredHelp", "removed"],
    ["newHelp", "added"],
  ]) {
    const change = report.changes.find((change) => change.name === name)!
    assert.equal(change.reason, reason)
    assert.equal(change.relevance, "unchecked")
  }
  const label = report.changes.find((change) => change.name === "label")!
  assert.equal(label.reason, "fact-changed")
  assert.equal(label.relevance, "related")
  assert.deepEqual(
    label.evidence?.uses.map((use) => [use.role, use.line]),
    [
      ["source", 2],
      ["example", 2],
    ],
  )
  assert.deepEqual(
    label.staleReferences.map((ref) => ref.entity),
    ["document:guide/usage"],
  )
  assert.equal(label.staleReferences[0]!.provenance[0]!.source, "content/pages/guide/usage.md")
  assert.equal(
    report.changes.find((change) => change.name === "spare")?.relevance,
    "unrelated-in-checked-scope",
  )
  assert.equal(report.changes.find((change) => change.name === "newOption")?.relevance, "unchecked")
  assert.equal(report.migration?.status, "exact")
  if (report.migration?.status === "exact" && report.migration.kind === "markdown")
    assert.match(report.migration.value.markdown, /number label/)
  const { upgradeGuide } = await import("../packages/cli/src/upgrade-guide.ts")
  const input = {
    package: name,
    before: before.version,
    after: after.version,
    files: ["source.ts"],
    migration: "migration",
    examples: ["usage"],
  }
  const guide = await upgradeGuide(root, input)
  assert.match(guide.markdown, /TS2322/)
  assert.match(guide.markdown, /number label/)
  assert.match(guide.markdown, /source.ts:2/)
  assert.equal(
    guide.changes.find((item) => item.name === "spare")?.relevance,
    "unrelated-in-checked-scope",
  )
  assert.equal(guide.checks[0]?.introduced[0]?.code, 2322)
  assert.deepEqual(guide.removedEditions, report.removedEditions)
  await assert.rejects(
    upgradeGuide(root, { ...input, afterPin: before.inventoryRevision }),
    /differs/,
  )
  await assert.rejects(
    upgradeGuide(root, { ...input, files: ["../2.0.0/source.ts"] }),
    /inside the project/,
  )
  const diagnostics = compareTypeScriptDiagnostics(
    before.program,
    after.program,
    before.files.map((file, i) => ({
      role: file.role,
      before: file.path,
      after: after.files[i]!.path,
    })),
  )
  for (const check of diagnostics) {
    assert.equal(check.status, "checked")
    assert.equal(check.baseline.length, 0)
    assert.deepEqual(
      check.introduced.map((error) => [error.line, error.code]),
      [[2, 2322]],
    )
  }
  assert.deepEqual(await historical.readExport("label"), original)
  await assert.rejects(
    reviewDocumentationUpgrade({
      software: name,
      before,
      after: { ...after, inventoryRevision: before.inventoryRevision },
    }),
    /differs/,
  )
})

test("same-line props owned by different types are tracked independently", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-prop-identity-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const declarations =
    "export interface Alpha { label: string }; export interface Beta { label: string }"
  await writeFile(join(root, "api.ts"), declarations)
  const path = join(root, "app.ts")
  await writeFile(
    path,
    'import type { Beta } from "./api"\nexport const beta = (x: Beta) => x.label',
  )
  const program = ts.createProgram([path], { noEmit: true, types: [], skipLibCheck: true })
  const { createHash } = await import("node:crypto")
  const source = {
    source: "api.ts",
    revision: createHash("sha256").update(declarations).digest("hex"),
    range: { start: 1, end: 1 },
    evidence: "extracted" as const,
  }
  const report = inspectTypeScriptUses(program, {
    packageDirectory: root,
    files: [{ path, role: "source" }],
    facts: {
      alpha: [{ ...source, symbol: "Alpha.label" }],
      beta: [{ ...source, symbol: "Beta.label" }],
      typo: [{ ...source, symbol: "Wrong.label" }],
    },
  })
  assert.equal(report.alpha!.complete, true)
  assert.deepEqual(report.alpha!.uses, [])
  assert.deepEqual(
    report.beta!.uses.map((use) => use.line),
    [2],
  )
  assert.equal(report.typo!.complete, false)
})

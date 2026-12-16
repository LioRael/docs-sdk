import test, { type TestContext } from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import {
  confirmDerivations,
  planDerivationConfirmation,
  reportDerivations,
} from "../packages/node/src/derivations.ts"
import { buildSite } from "../packages/site/src/build.ts"
import { capture } from "../packages/node/src/project.ts"
import { compileWebPublication } from "../packages/node/src/web-publication.ts"
import { check } from "../packages/cli/src/check.ts"
import { migrateTranslationAcknowledgements } from "../packages/cli/src/derivation-migration.ts"
import type { SemanticIndex } from "@docs-sdk-dev/core"

const source = "content/pages/tool/install.md"
const target = "content/pages/tool/@platform=ios/installer.md"
const config = `export default {
  dimensions: { platform: {values:["web","ios","linux"], default:"web", derivation:{from:"web"}} },
  contracts: {"derivation-current": {severity:"error"}}
}`
const selection = { document: "tool/install", context: { platform: "ios" } }

async function fixture(t: TestContext) {
  const cwd = resolve(".docs-sdk")
  await mkdir(cwd, { recursive: true })
  const root = await mkdtemp(resolve(cwd, "derivations-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const write = async (file: string, contents: string) => {
    const path = resolve(root, file)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, contents)
  }
  await write("docs.config.ts", config)
  await write("docs.inputs.json", '{"schemaVersion":1,"include":[]}')
  await write(source, "# Install\n\nRun the installer.\n")
  await write(target, "---\nid: install\n---\n\n# iOS installer\n\nOpen the installer.\n")
  return { root, write, lock: resolve(root, "docs.derivations.json") }
}

test("confirm derivations from a reviewed snapshot and preserve state across source edits and path changes", async (t) => {
  const { root, write, lock } = await fixture(t)
  const missing = await reportDerivations(root, {
    context: { platform: "linux" },
    requireCurrent: true,
  })
  assert.equal(missing.status, "fail")
  assert.equal(missing.rows[0]?.status, "missing")
  const initial = await reportDerivations(root, selection)
  assert.equal(initial.rows[0]?.status, "untracked")
  assert.match(initial.rows[0]?.source.revision ?? "", /^[0-9a-f]{64}$/)
  assert.equal((await check(root)).status, "fail")
  await assert.rejects(readFile(lock), { code: "ENOENT" })

  await write(
    target,
    "---\nid: install\n---\n\n# iOS installer\n\nOpen and authorize the installer.\n",
  )
  const plan = await planDerivationConfirmation(root, {
    ...selection,
    sourceReview: initial.sourceReview,
  })
  assert.ok(plan.review)
  await assert.rejects(readFile(lock), { code: "ENOENT" })
  await write(source, "# Install\n\nRun the installer and log in.\n")
  await assert.rejects(confirmDerivations(root, plan.review), { code: "DOCS_PLAN_STALE" })
  await assert.rejects(
    planDerivationConfirmation(root, { ...selection, sourceReview: initial.sourceReview }),
    { code: "DOCS_PLAN_STALE" },
  )

  const refreshed = await reportDerivations(root, selection)
  const reviewed = await planDerivationConfirmation(root, {
    ...selection,
    sourceReview: refreshed.sourceReview,
  })
  assert.ok(reviewed.review)
  assert.equal((await confirmDerivations(root, reviewed.review)).status, "applied")
  const bytes = await readFile(lock, "utf8")
  assert.equal((await confirmDerivations(root, reviewed.review)).status, "already_current")
  assert.equal(await readFile(lock, "utf8"), bytes)
  const current = await reportDerivations(root, selection)
  assert.equal(current.rows[0]?.status, "current")
  assert.equal(current.rows[0]?.target.revision, refreshed.rows[0]?.target.revision)
  assert.equal(current.rows[0]?.source.revision, refreshed.rows[0]?.source.revision)
  assert.equal((await check(root)).status, "pass")
  assert.ok((await compileWebPublication(root)).manifest.documents.length > 0)
  await buildSite(root)

  await rename(
    resolve(root, target),
    resolve(root, "content/pages/tool/@platform=ios/get-started.md"),
  )
  assert.equal((await reportDerivations(root, selection)).rows[0]?.status, "current")
  await write(source, "# Install\n\nRun the installer, then use your security key.\n")
  const stale = await reportDerivations(root, { ...selection, requireCurrent: true })
  assert.equal(stale.status, "fail")
  assert.equal(stale.rows[0]?.status, "stale")
  assert.equal(stale.rows[0]?.acknowledged?.revision, current.rows[0]?.source.revision)
  assert.notEqual(stale.rows[0]?.source.revision, stale.rows[0]?.acknowledged?.revision)
  assert.ok((await check(root)).findings.some(({ contract }) => contract === "derivation-current"))
  const changed = await check(root, { changed: true })
  assert.equal(changed.scope.mode, "changed")
  assert.ok(
    changed.findings.some(
      ({ contract, entity }) =>
        contract === "derivation-current" && entity === "document:tool/install@platform=ios",
    ),
  )
  await assert.rejects(compileWebPublication(root), { code: "DOCS_CONTRACT_FAILED" })
  assert.equal(await readFile(lock, "utf8"), bytes)
})

test("a confirmation refuses target changes and conflicting batches", async (t) => {
  const { root, write, lock } = await fixture(t)
  const original = await planDerivationConfirmation(root, selection)
  assert.ok(original.review)
  await write(target, "---\nid: install\n---\n# Changed target\n\nA different edition.\n")
  await assert.rejects(confirmDerivations(root, original.review), { code: "DOCS_PLAN_STALE" })
  await write(
    "content/pages/tool/@platform=linux/install.md",
    "# Linux installer\n\nInstall the package.\n",
  )
  const batch = await planDerivationConfirmation(root)
  const single = await planDerivationConfirmation(root, selection)
  assert.ok(batch.review && single.review)
  assert.equal(batch.rows.length, 2)
  await confirmDerivations(root, single.review)
  await assert.rejects(confirmDerivations(root, batch.review), { code: "DOCS_PLAN_STALE" })
  const selected = {
    document: ["document:tool/install@platform=ios", "document:tool/install@platform=linux"],
  }
  const report = await reportDerivations(root, selected)
  const next = await planDerivationConfirmation(root, {
    ...selected,
    sourceReview: report.sourceReview,
  })
  assert.ok(next.review)
  await confirmDerivations(root, next.review)
  assert.equal((await reportDerivations(root)).summary.current, 2)
  const lockContent = JSON.parse(await readFile(lock, "utf8")) as {
    acknowledgements: Record<string, unknown>
  }
  assert.deepEqual(Object.keys(lockContent.acknowledgements), [
    "document:tool/install@platform=ios",
    "document:tool/install@platform=linux",
  ])
})

test("historical migration distinguishes unverifiable and confirmed revisions while leaving untracked editions alone", async (t) => {
  const { root, write, lock } = await fixture(t)
  await write("docs.config.ts", config.replace('from:"web"', 'from:"web",track:"authored"'))
  await write(
    "content/pages/tool/@platform=linux/install.md",
    "# Linux installer\n\nInstall the package.\n",
  )
  const current = await reportDerivations(root, selection)
  const sourceRevision = current.rows[0]!.source.revision!
  const priorRevision = "legacy-opaque-revision"
  const legacy: SemanticIndex = {
    schemaVersion: 1,
    relations: [],
    entities: [
      {
        type: "document",
        id: "document:tool/install",
        variants: [
          {
            variantId: "document:tool/install@platform=ios",
            context: { platform: "ios" },
            revision: "b".repeat(64),
            provenance: [],
            data: {
              translation: { from: { platform: "web" }, revision: priorRevision },
            },
          },
          {
            variantId: "document:tool/install@platform=linux",
            context: { platform: "linux" },
            revision: "c".repeat(64),
            provenance: [],
            data: {
              translation: { from: { platform: "web" }, revision: sourceRevision },
            },
          },
          {
            variantId: "document:tool/install@platform=web",
            context: { platform: "web" },
            revision: "d".repeat(64),
            provenance: [],
            data: { authored: sourceRevision },
          },
        ],
      },
    ],
  }
  // Legacy tracking stored the explicit default context; preserve its exact source key and reviewed digest.
  await mkdir(dirname(resolve(root, "content/pages/tool/@platform=web/install.md")), {
    recursive: true,
  })
  await rename(resolve(root, source), resolve(root, "content/pages/tool/@platform=web/install.md"))
  const migrated = migrateTranslationAcknowledgements(legacy)
  assert.deepEqual(
    migrated.acknowledgements["document:tool/install@platform=ios"]?.[
      "document:tool/install@platform=web"
    ],
    {
      variant: "document:tool/install@platform=web",
      domain: "authored",
      version: 1,
      revision: priorRevision,
      verification: "unverifiable",
    },
  )
  await write("docs.derivations.json", JSON.stringify(migrated, null, 2) + "\n")
  const { summary } = await reportDerivations(root)
  assert.equal(summary.unverifiable, 1)
  assert.equal(summary.current, 1)
  assert.ok(await readFile(lock, "utf8"))
})

test("provider revision changes invalidate review without changing the captured source snapshot", async (t) => {
  const { root, write, lock } = await fixture(t)
  await write(
    "docs.config.ts",
    `import { defineSource } from "@docs-sdk-dev/core/sources"
export default {
    sources: [defineSource({
      sourceId: "external",
      implementationRevision: "1",
      async load() {
        const { readFile } = await import("node:fs/promises")
        return { facts: [{
          id: "schema:origin",
          type: "schema",
          data: { title: await readFile(${JSON.stringify(resolve(root, ".docs-sdk/provider"))}, "utf8") },
          provenance: [],
        }] }
      },
    })],
  }`,
  )
  await write(".docs-sdk/provider", "Initial source.")
  await write(
    "content/pages/tool/external.md",
    "---\nderivedFrom:\n  entity: schema:origin\n---\n# External guide\n\nFollow the source.",
  )
  await rm(resolve(root, target))
  const before = await reportDerivations(root)
  assert.equal(before.rows[0]?.source.variantId, "schema:origin")
  const plan = await planDerivationConfirmation(root, { sourceReview: before.sourceReview })
  assert.ok(plan.review)
  await write(".docs-sdk/provider", "New provider result.")
  assert.equal((await capture(root)).revision, before.snapshotRevision)
  await assert.rejects(confirmDerivations(root, plan.review), { code: "DOCS_PLAN_STALE" })
  await assert.rejects(planDerivationConfirmation(root, { sourceReview: before.sourceReview }), {
    code: "DOCS_PLAN_STALE",
  })
  await assert.rejects(readFile(lock), { code: "ENOENT" })

  const current = await planDerivationConfirmation(root)
  assert.ok(current.review)
  await confirmDerivations(root, current.review)
  assert.match(await readFile(lock, "utf8"), /schema:origin/)
  assert.equal((await reportDerivations(root)).summary.current, 1)
})

test("a generated edition is reviewed through its field overlay instead of a confirmation", async (t) => {
  const { root, write } = await fixture(t)
  await write(
    "docs.config.ts",
    `export default { dimensions: { locale: {values:["en","zh-CN"], default:"en", derivation:{from:"en", track:"authored"}} } }`,
  )
  await rm(resolve(root, source))
  await rm(resolve(root, target))
  await write(
    "content/pages/tool/status.extension.ts",
    `import { schema } from "@docs-sdk-dev/core"
import { defineCollection, defineTemplate, markdown } from "@docs-sdk-dev/core/authoring"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { defineSource, readDimensionData } from "@docs-sdk-dev/core/sources"
const text = schema.object({ title: schema.string(), body: schema.string() })
const defaults = { title: "Status", body: "Generated status." }
export default defineExtension({ id: "status", version: "1", collections: [defineCollection({
  id: "tool", scope: "tool",
  template: defineTemplate({ id: "status", source: "content/pages/tool/status.extension.ts", revision: "1", sections: { body: ({ data }) => markdown(data.body) } }),
  from: defineSource({ async load(host) {
    const editions = await readDimensionData(host, "content/pages/tool/status.data.json", text, defaults, [{ locale: "en" }])
    return { records: [
      { id: "status", title: defaults.title, dimensions: { locale: "en" }, data: defaults },
      ...editions.filter(({ context }) => context.locale !== "en").map(({ context, data, provenance, review }) => ({
        id: "status", title: data.title, dimensions: context, provenance, data,
        ...(review && { derivationOverlay: review }),
      })),
    ] }
  } }),
})] })`,
  )
  const overlay = "content/pages/tool/@locale=zh-CN/status.data.json"
  await write(
    overlay,
    JSON.stringify({ $overlay: [{ path: ["title"], from: "Status", value: "状态" }] }),
  )
  const pending = await reportDerivations(root, { requireCurrent: true })
  assert.equal(pending.status, "fail")
  assert.deepEqual(
    pending.rows.map((row) => [row.status, row.target.variantId, row.overlay]),
    [["untracked", "document:tool/status@locale=zh-CN", { source: overlay, pending: [["body"]] }]],
  )
  assert.deepEqual(
    await planDerivationConfirmation(root),
    { snapshotRevision: pending.snapshotRevision, rows: [] },
    "an overlay row is not acknowledged in docs.derivations.json",
  )
  await write(
    overlay,
    JSON.stringify({
      $overlay: [
        { path: ["title"], from: "Status", value: "状态" },
        { path: ["body"], from: "Generated status.", value: "生成的状态。" },
      ],
    }),
  )
  const current = await reportDerivations(root, { requireCurrent: true })
  assert.equal(current.status, "pass")
  assert.deepEqual(current.summary.current, 1)
})

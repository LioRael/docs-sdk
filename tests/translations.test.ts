import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { check, translations } from "../packages/cli/src/check.ts"

test("translations: missing, untracked, current after recording translatedFrom, stale when the original changes", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/translations-"))
  const write = async (path: string, text: string) => {
    await mkdir(dirname(resolve(root, path)), { recursive: true })
    await writeFile(resolve(root, path), text)
  }
  try {
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    await write(
      "content/pages/tool/@version=v2/@locale=en/install.md",
      "# Install\n\nRun the installer.\n",
    )
    await write(
      "content/pages/tool/@version=v2/@locale=fr/installer.md",
      "---\nid: install\n---\n\n# Installer\n\nLancez l'installateur.\n",
    )
    const definition = resolve(root, "content/project.ts")
    const original = await readFile(definition, "utf8")
    await writeFile(
      definition,
      `${original}\nexport const editions = { defaultLocale: "en", locales: ["en", "fr", "de"] }\n`,
    )

    const first = await translations(root, { scope: "tool" })
    assert.deepEqual(
      first.rows.map((row) => [row.locale, row.status, row.context]),
      [
        ["de", "missing", { version: "v2" }],
        ["fr", "untracked", { version: "v2" }],
      ],
    )
    assert.deepEqual(first.summary, { missing: 1, untracked: 1, stale: 0, current: 0 })
    const revision = first.rows[1]!.revision
    assert.match(revision, /^[0-9a-f]{64}$/)
    assert.deepEqual(
      (await translations(root, { scope: "tool", locale: "fr" })).rows.map((row) => row.locale),
      ["fr"],
      "filtered by locale",
    )

    // Record the reviewed revision: the translation is current, and no contract finding names it.
    await write(
      "content/pages/tool/@version=v2/@locale=fr/installer.md",
      `---\nid: install\ntranslatedFrom: "${revision}"\n---\n\n# Installer\n\nLancez l'installateur.\n`,
    )
    assert.deepEqual(
      (await translations(root, { scope: "tool", locale: "fr" })).rows.map((row) => row.status),
      ["current"],
    )
    const stale = (report: Awaited<ReturnType<typeof check>>) =>
      report.findings.filter(
        (finding) =>
          finding.contract === "translation-current" && finding.entity.includes("tool/install"),
      )
    assert.deepEqual(stale(await check(root)), [])

    // Editing the original makes the translation stale; the report and the contract both give the new revision.
    await write(
      "content/pages/tool/@version=v2/@locale=en/install.md",
      "# Install\n\nRun the installer, then sign in.\n",
    )
    const changed = (await translations(root, { scope: "tool", locale: "fr" })).rows[0]!
    assert.equal(changed.status, "stale")
    assert.notEqual(changed.revision, revision)
    assert.match(
      stale(await check(root))[0]!.message,
      new RegExp(`record ${changed.revision} as its revision`),
    )

    // translatedFrom belongs on a translation, and needs a default locale to say what it translates.
    await write(
      "content/pages/tool/@version=v2/@locale=en/install.md",
      `---\ntranslatedFrom: "${revision}"\n---\n# Install\n`,
    )
    const snapshot = await capture(root)
    await assert.rejects(
      async () => project(snapshot, await loadProject(root, snapshot)).compile(),
      { code: "DOCS_PAGE_INVALID", message: /default locale/ },
    )
    await write("content/pages/tool/@version=v2/@locale=en/install.md", "# Install\n")
    await writeFile(definition, original)
    const unset = await capture(root)
    await assert.rejects(async () => project(unset, await loadProject(root, unset)).compile(), {
      code: "DOCS_PAGE_INVALID",
      message: /needs editions\.defaultLocale/,
    })
    await write(
      "content/pages/tool/@version=v2/@locale=fr/installer.md",
      "---\nid: install\n---\n\n# Installer\n",
    )
    await assert.rejects(
      translations(root),
      { code: "DOCS_PROJECT_INVALID", message: /needs editions\.defaultLocale/ },
      "the report needs a default locale too",
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("sibling scopes can translate from different original languages", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/translation-scopes-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    resolve(root, "docs.config.ts"),
    `export default { scopes: {
    reader:{dimensions:{locale:{values:["en","fr"],default:"en"}}},
    editor:{dimensions:{locale:{values:["en","fr"],default:"fr"}}}
  }}`,
  )
  for (const [scope, locale] of [
    ["reader", "en"],
    ["editor", "fr"],
  ]) {
    const folder = resolve(root, "content/pages", scope!, "@locale=" + locale)
    await mkdir(folder, { recursive: true })
    await writeFile(resolve(folder, "usage.md"), "# Usage")
  }
  const report = await translations(root)
  assert.equal(report.defaultLocale, undefined)
  assert.deepEqual(
    report.rows.map((row) => [row.document, row.originalLocale, row.locale, row.status]),
    [
      ["document:editor/usage", "fr", "en", "missing"],
      ["document:reader/usage", "en", "fr", "missing"],
    ],
  )
})

import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { checkSite, publish, withWeb } from "../packages/cli/src/web.ts"
import { writeOutputs } from "../packages/node/src/web.ts"
import {
  publicationHistory,
  rollbackPublication,
  withPublicationLock,
} from "../packages/node/src/publications.ts"
import { impact } from "../packages/cli/src/impact.ts"
import { execute } from "../packages/cli/src/operations.ts"

test("public/ is copied byte for byte, checked against generated output, and attributed as projection", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/public-"))
  try {
    const image = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0x00, 0xfe, 0x80,
    ])
    await mkdir(resolve(root, "public/images"), { recursive: true })
    await writeFile(resolve(root, "public/images/logo.png"), image)
    await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
    const guide = resolve(root, "content/pages/guide/getting-started.md")
    const text = "# Getting started\n\n![Logo](/images/logo.png)\n"
    await writeFile(guide, text)
    const settings = resolve(root, "docs.config.ts")
    await writeFile(settings, "export default {}")

    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    const documents = await project(snapshot, definition).compile()
    const options = {
      contracts: definition.contracts,
      site: definition.site,
      redirects: definition.redirects,
    }
    const logo = resolve(root, "public/images/logo.png")
    await rm(logo)
    await withWeb(root, snapshot, documents, async (web) => {
      const edited = structuredClone(documents)
      const page = edited.find((item) => item.identity.id === "getting-started")!
      const body = page.sections[0]!.artifacts[0]!
      body.links = [{ url: "/assets/media/missing.svg", image: true, line: 7 }]
      await assert.rejects(
        writeOutputs(web.output, edited, "preview", web, { ...options, snapshot }),
        {
          code: "DOCS_LINK_BROKEN",
          message: /missing\.svg/,
        },
      )
      await mkdir(resolve(web.output, "assets/media"), { recursive: true })
      await writeFile(resolve(web.output, "assets/media/valid icon.svg"), "<svg/>")
      body.links = [{ url: "/assets/media/valid%20icon.svg?v=2", image: true, line: 7 }]
      await writeOutputs(web.output, edited, "preview", web, { ...options, snapshot })
      assert.deepEqual(await readFile(resolve(web.output, "images/logo.png")), image)
    })
    await assert.rejects(
      publish(root, snapshot, documents, options),
      /Sources changed during build/,
    )
    await writeFile(logo, image)
    const release = await publish(root, snapshot, documents, options)
    const verify = await execute(
      root,
      { operation: "docs.verify", input: { expectedRevision: release.inventoryRevision } },
      ["read"],
    )
    assert.equal(verify.status, "ok")
    await writeFile(guide, text + "\n![Missing emitted logo](/assets/not-emitted.svg)\n")
    const badAsset = await execute(root, { operation: "docs.build" }, ["read", "write"])
    assert.equal(badAsset.diagnostics[0]?.code, "DOCS_LINK_BROKEN")
    assert.equal(
      (
        await execute(
          root,
          { operation: "docs.verify", input: { expectedRevision: release.inventoryRevision } },
          ["read"],
        )
      ).status,
      "ok",
    )
    await writeFile(guide, text)
    const inventory = JSON.parse(
      await readFile(resolve(root, "dist/site/artifacts.json"), "utf8"),
    ) as { files: Record<string, { bytes: number }> }
    assert.equal(inventory.files["images/logo.png"].bytes, image.length)
    assert.deepEqual(
      await readFile(resolve(root, "dist/site/images/logo.png")),
      image,
      "binary bytes survive",
    )
    const manifest = JSON.parse(
      await readFile(resolve(root, "dist/site/manifest.json"), "utf8"),
    ) as { snapshot: { roles: Record<string, string> } }
    assert.equal(manifest.snapshot.roles["public/images/logo.png"], "projection")
    const second = await publish(root, snapshot, documents, {
      ...options,
      site: { ...options.site, title: "Second release" },
    })
    assert.deepEqual(await publicationHistory(root), {
      active: second.buildRevision,
      revisions: [release.buildRevision, second.buildRevision].sort(),
    })
    const firstPage = await publicationHistory(root, { limit: 1 })
    assert.ok("historyRevision" in firstPage)
    const readHistory = await execute(
      root,
      { operation: "docs.history", input: { limit: 1 } },
      ["read"],
      false,
    )
    assert.equal(readHistory.status, "ok")
    assert.deepEqual(readHistory.result, firstPage)
    const next = {
      offset: firstPage.nextOffset,
      limit: 1,
      expectedHistoryRevision: firstPage.historyRevision,
    }
    assert.equal(firstPage.total, 2)
    assert.equal(next.offset, 1)
    assert.match(firstPage.historyRevision, /^[0-9a-f]{64}$/)
    await assert.rejects(publicationHistory(root, { offset: 1 }), { code: "DOCS_PLAN_STALE" })
    const nextPage = await withPublicationLock(root, () => publicationHistory(root, next))
    assert.ok("historyRevision" in nextPage)
    assert.ok(nextPage.writer?.pid === process.pid)
    assert.equal(nextPage.historyRevision, firstPage.historyRevision)
    assert.equal(nextPage.nextOffset, undefined)
    assert.deepEqual(
      [...firstPage.revisions, ...nextPage.revisions],
      [release.buildRevision, second.buildRevision].sort(),
    )
    const rollback = { revision: release.buildRevision, expectedCurrent: second.buildRevision }
    await withPublicationLock(root, () =>
      assert.rejects(rollbackPublication(root, rollback), { code: "DOCS_WRITE_CONFLICT" }),
    )
    await assert.rejects(
      rollbackPublication(root, { ...rollback, expectedCurrent: "0".repeat(64) }),
      { code: "DOCS_WRITE_CONFLICT" },
    )
    assert.equal((await rollbackPublication(root, rollback)).alreadyCurrent, false)
    const staleHistory = await execute(root, { operation: "docs.history", input: next }, ["read"])
    assert.equal(staleHistory.diagnostics[0]?.code, "DOCS_PLAN_STALE")
    await rm(resolve(root, ".docs-sdk/snapshot.json"))
    assert.equal((await impact(root)).baseline.buildRevision, release.buildRevision)
    const damaged = resolve(root, "dist/revisions", second.buildRevision, "images/logo.png")
    await writeFile(damaged, Buffer.alloc(image.length))
    await assert.rejects(
      rollbackPublication(root, {
        revision: second.buildRevision,
        expectedCurrent: release.buildRevision,
      }),
      { code: "DOCS_ARTIFACT_INTEGRITY" },
    )
    assert.equal((await publicationHistory(root)).active, release.buildRevision)
    await assert.rejects(
      publish(root, snapshot, documents, { site: { labels: { fr: { onThisPag: "x" } } } }),
      { code: "DOCS_SITE_INVALID", message: /site\.labels\.fr\.onThisPag is not a label/ },
      "label mistakes are site configuration errors",
    )

    assert.throws(() => checkSite(documents, definition.redirects, ["public/images/missing.png"]), {
      code: "DOCS_LINK_BROKEN",
      message: /\/images\/logo\.png is not a file in public\//,
    })
    for (const [file, inside] of [
      ["public/manifest.json", /a file the build writes/],
      ["public/content/x.md", /a directory the build writes/],
      [
        "public/guide/getting-started/extra.png",
        /the page or redirect at \/guide\/getting-started\//,
      ],
      ["public/guide", /the page or redirect at \/guide\/getting-started\//],
      ["public/assets", /a directory the build writes/],
    ] as const)
      assert.throws(
        () => checkSite(documents, definition.redirects, ["public/images/logo.png", file]),
        { code: "DOCS_PUBLIC_CONFLICT", message: inside },
      )

    assert.doesNotThrow(() =>
      checkSite(documents, definition.redirects, [
        "public/images/logo.png",
        "public/guide/screenshot.png",
      ]),
    )
    for (const file of ["public/guide/index.html", "public/guide/index.html/image.png"])
      assert.throws(
        () => checkSite(documents, definition.redirects, ["public/images/logo.png", file]),
        { code: "DOCS_PUBLIC_CONFLICT" },
      )

    // Check that author-facing validation delegates site settings and reports link source locations.
    const validate = () => execute(root, { operation: "docs.validate", input: {} }, ["read"])
    await writeFile(settings, 'export default { site: { image: "/images/missing.png" } }')
    const [settingError] = (await validate()).diagnostics
    assert.equal(settingError?.code, "DOCS_SITE_INVALID")
    assert.equal(settingError?.field, "site.image")
    await writeFile(settings, "export default {}")
    await writeFile(guide, text + "\nSee [it](?edition=v2#no-such-anchor).\n")
    const [linkError] = (await validate()).diagnostics
    assert.deepEqual(
      [linkError?.code, linkError?.source, linkError?.line],
      ["DOCS_REFERENCE_UNKNOWN", "content/pages/guide/getting-started.md", 5],
    )
    await writeFile(guide, text)

    await writeFile(resolve(root, "dist/site/images/logo.png"), Buffer.alloc(image.length))
    await assert.rejects(publish(root, snapshot, documents, options), {
      code: "DOCS_ARTIFACT_INTEGRITY",
      message: /logo.png/,
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

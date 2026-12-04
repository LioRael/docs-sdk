import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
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
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    const image = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0x00, 0xfe, 0x80,
    ])
    await mkdir(resolve(root, "public/images"), { recursive: true })
    await writeFile(resolve(root, "public/images/logo.png"), image)
    const guide = resolve(root, "content/pages/guide/getting-started.md")
    await writeFile(guide, `${await readFile(guide, "utf8")}\n![Logo](/images/logo.png)\n`)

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
    const beforeImageEdit = await readFile(guide, "utf8")
    await writeFile(guide, beforeImageEdit + "\n![Missing emitted logo](/assets/not-emitted.svg)\n")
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
    await writeFile(guide, beforeImageEdit)
    const inventory = JSON.parse(await readFile(resolve(root, "dist/site/artifacts.json"), "utf8"))
    assert.equal(inventory.files["images/logo.png"].bytes, image.length)
    for (const path of [
      "manifest.json",
      "index.html",
      "search.json",
      "guide/getting-started/index.html",
    ])
      assert.ok(inventory.files[path], path)
    assert.equal(
      (await publish(root, snapshot, documents, options)).inventoryRevision,
      release.inventoryRevision,
    )
    assert.deepEqual(
      await readFile(resolve(root, "dist/site/images/logo.png")),
      image,
      "binary bytes survive",
    )
    const manifest = JSON.parse(await readFile(resolve(root, "dist/site/manifest.json"), "utf8"))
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
    const recordPath = resolve(root, ".docs-sdk/publications", release.buildRevision + ".json")
    const recordText = await readFile(recordPath, "utf8")
    const altered = JSON.parse(recordText)
    altered.files["public/images/logo.png"] = "0".repeat(64)
    await writeFile(recordPath, JSON.stringify(altered))
    await assert.rejects(rollbackPublication(root, rollback), { code: "DOCS_PUBLICATION_INVALID" })
    assert.equal((await publicationHistory(root)).active, second.buildRevision)
    await writeFile(recordPath, recordText)
    assert.equal((await rollbackPublication(root, rollback)).alreadyCurrent, false)
    const staleHistory = await execute(
      root,
      { operation: "docs.history", input: next },
      ["read"],
      false,
    )
    assert.equal(staleHistory.diagnostics[0]?.code, "DOCS_PLAN_STALE")
    assert.equal((await rollbackPublication(root, rollback)).alreadyCurrent, true)
    await writeFile(recordPath, JSON.stringify(altered))
    await assert.rejects(impact(root, { mode: "files" }), { code: "DOCS_PUBLICATION_INVALID" })
    await writeFile(recordPath, recordText)
    // Impact pins its input record to the directory it opened, even after a crash interrupts the compatibility copy.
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
      ["public/guide", /the page or redirect at \/guide\/overview\//],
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

    // docs validate checks site settings too, so a bad one fails before a build would.
    const settings = resolve(root, "content/settings.ts")
    const original = await readFile(settings, "utf8")
    const siteDefinition = /^export const site = \{(?:[^\n]*\}$|[\s\S]*?^\})/m
    assert.match(original, siteDefinition)
    const validate = async () =>
      await execute(root, { operation: "docs.validate", input: {} }, ["read"])
    assert.equal((await validate()).status, "ok")
    for (const [setting, field] of [
      ['image: "/images/missing.png"', "site.image"],
      ['editUrl: "https://example.com/no-placeholder"', "site.editUrl"],
      ['githubUrl: "https://github.com/acme/docs/issues"', "site.githubUrl"],
      ['title: " "', "site.title"],
      ['navigation: { titles: { guide: "" } }', "site.navigation.titles"],
    ] as const) {
      await writeFile(
        settings,
        original.replace(
          siteDefinition,
          `export const site = { url: "https://docs-sdk.dev", ${setting} }`,
        ),
      )
      const response = await validate()
      assert.deepEqual(
        [response.status, response.diagnostics[0]?.code, response.diagnostics[0]?.field],
        ["error", "DOCS_SITE_INVALID", field],
        setting,
      )
    }
    await writeFile(
      settings,
      original.replace(
        siteDefinition,
        'export const site = { url: "https://docs-sdk.dev", image: "/images/logo.png" }',
      ),
    )
    assert.equal((await validate()).status, "ok", "an image in public/ is valid")

    // Link errors from compiling name the line, not only the file.
    await writeFile(settings, original)
    const authoring = resolve(root, "content/pages/guide/authoring.mdx")
    const authored = await readFile(authoring, "utf8")
    await writeFile(
      authoring,
      authored +
        "\n### Déployer\n\n[Heading](#d%C3%A9ployer) · [Edition](?edition=v2#d%C3%A9ployer) · [Redirect](/guide/start/) · [Home](/) · [Source](/content/guide/authoring/index.md)\n",
    )
    assert.equal(
      (await validate()).status,
      "ok",
      "compilation accepts the same anchors, redirects, home and Markdown files as publication",
    )
    for (const [link, message] of [
      ["?edition=v2#no-such-anchor", /Unresolved documentation link/],
      ["/guide/nope/", /Unresolved documentation link \/guide\/nope\//],
      ["./missing.md", /No published route for \.\/missing\.md/],
    ] as const) {
      await writeFile(authoring, `${authored}\nSee [it](${link}).\n`)
      const [diagnostic] = (await validate()).diagnostics
      assert.deepEqual(
        [diagnostic?.code, diagnostic?.source, diagnostic?.line],
        [
          "DOCS_REFERENCE_UNKNOWN",
          "content/pages/guide/authoring.mdx",
          authored.split("\n").length + 1,
        ],
        link,
      )
      assert.match(diagnostic!.message, message)
    }
    await writeFile(authoring, authored)
    await writeFile(resolve(root, "dist/site/images/logo.png"), Buffer.alloc(image.length))
    await assert.rejects(publish(root, snapshot, documents, options), {
      code: "DOCS_ARTIFACT_INTEGRITY",
      message: /logo.png/,
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

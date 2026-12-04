import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSemanticIndex } from "@docs-sdk-dev/core"
import { capture, digest, loadProject, project } from "../packages/node/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"
import { check } from "../packages/cli/src/check.ts"

test("frontmatter sets the slug, keeps custom fields, and pins entities that docs check watches", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/frontmatter-"))
  try {
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    const compile = async () => {
      const snapshot = await capture(root)
      const loaded = await loadProject(root, snapshot)
      return { snapshot, loaded, documents: await project(snapshot, loaded).compile() }
    }
    // The current revision of the API operation the page describes.
    const { documents: before } = await compile()
    const revision = buildSemanticIndex(before, { digest }).index.entities.find(
      (entity) => entity.id === "api:reference/getComponent",
    )!.variants[0]!.factRevision!
    const page = (pin: string) =>
      [
        "---",
        "slug: fetching",
        "tags: [api, read]",
        "references:",
        `  - object: api:reference/getComponent`,
        `    pin: {variant: "api:reference/getComponent", domain: fact, version: 1, revision: "${pin}"}`,
        "---",
        "",
        "# Fetch a component",
        "",
        "Call the [get operation](/reference/get-component/). See [authoring](./authoring.mdx).",
        "",
      ].join("\n")
    await writeFile(resolve(root, "content/pages/guide/fetch.md"), page(revision))

    const { snapshot, loaded, documents } = await compile()
    const fetch = documents.find((document) => document.identity.id === "fetch")!
    assert.deepEqual([fetch.route, fetch.meta], ["/guide/fetching/", { tags: ["api", "read"] }])
    await publish(root, snapshot, documents, { site: loaded.site, redirects: loaded.redirects })
    const manifest = JSON.parse(
      await readFile(resolve(root, "dist/site/manifest.json"), "utf8"),
    ) as { documents: { route: string; meta?: unknown }[] }
    assert.deepEqual(
      manifest.documents.find((document) => document.route === "/guide/fetching/")!.meta,
      { tags: ["api", "read"] },
      "custom fields reach the manifest",
    )
    const pins = (report: Awaited<ReturnType<typeof check>>) =>
      report.findings.filter((finding) => finding.contract === "reference-current")
    assert.deepEqual(pins(await check(root)), [], "pinned at the current revision")

    // The operation changes: the page is flagged with the revision to pin after review.
    const spec = resolve(root, "content/api/components.openapi.json")
    await writeFile(
      spec,
      (await readFile(spec, "utf8")).replace(
        '"Return one component by its ID."',
        '"Return one component, with its examples, by its ID."',
      ),
    )
    const [finding] = pins(await check(root))
    assert.equal(finding?.entity, "document:guide/fetch")
    assert.match(
      finding!.message,
      /api:reference\/getComponent changed since review\. Review api:reference\/getComponent, then pin its fact revision [0-9a-f]{64}\./,
    )
    assert.doesNotMatch(finding!.message, new RegExp(revision))

    // A misspelled field is kept, and named as a likely typo.
    await writeFile(
      resolve(root, "content/pages/guide/fetch.md"),
      page(revision).replace("tags:", "descripton: Fetch one.\ntags:"),
    )
    const typo = (await check(root)).findings.find((item) => item.contract === "page-fields-known")
    assert.match(typo!.message, /descripton looks like description/)
    assert.equal(typo!.severity, "warning")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

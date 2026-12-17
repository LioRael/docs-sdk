import assert from "node:assert/strict"
import { cp, mkdtemp, readFile, readdir, rename, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { applyMigration, migrateDocumentation } from "../packages/cli/src/migrate.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"

type NavigationNode = { title: string; route: string; children: NavigationNode[] }

const fixtures = resolve("tests/fixtures/framework-migrations")
const cases = {
  mintlify: {
    source: "docs",
    base: "/",
    counts: [5, 5],
    url: "/community/antitrust",
    title: "Antitrust Policy",
    anchor: "participation",
    group: "Community",
    loss: "MIGRATE_LINK",
  },
  docusaurus: {
    source: "docs",
    base: "/docs",
    counts: [3, 2],
    url: "/docs/tutorial-basics/create-a-page",
    title: "Create a Page",
    anchor: "create-your-first-react-page",
    group: "Tutorial - Basics",
    loss: "MIGRATE_MDX",
  },
  starlight: {
    source: "src/content/docs",
    base: "/",
    counts: [3, 2],
    url: "/guides/example",
    title: "Example Guide",
    anchor: "further-reading",
    group: "Guides",
    loss: "MIGRATE_LAYOUT",
  },
  vitepress: {
    source: "docs",
    base: "/",
    counts: [3, 1],
    url: "/markdown-examples.html",
    title: "Markdown Extension Examples",
    anchor: "syntax-highlighting",
    group: "Examples",
    loss: "MIGRATE_RUNTIME",
  },
  nextra: {
    source: "app",
    base: "/",
    counts: [4, 3],
    url: "/docs/one-level",
    title: "One level page",
    anchor: "",
    group: "Documentation",
    loss: "MIGRATE_ROOT_PLACEMENT",
  },
}

for (const [from, example] of Object.entries(cases))
  test(
    "tagged " +
      from +
      " inputs preserve reviewed routes, navigation, metadata and source diagnostics",
    async (t) => {
      const directory = join(fixtures, from)
      const pins = (
        JSON.parse(await readFile(join(fixtures, "pins.json"), "utf8")) as Record<
          string,
          { files: unknown; generated?: Record<string, string> }
        >
      )[from]
      for (const [path, value] of Object.entries(
        pins.files as Record<string, { sha256: string }>,
      )) {
        assert.equal(digest(await readFile(join(directory, path))), value.sha256, path)
      }
      for (const [path, hash] of Object.entries(pins.generated ?? {}))
        assert.equal(digest(await readFile(join(directory, path))), hash, path)
      const root = await mkdtemp(join(tmpdir(), "docs-real-" + from + "-"))
      t.after(() => rm(root, { recursive: true, force: true }))
      await cp(
        join(directory, "project"),
        from === "mintlify" || from === "vitepress" ? join(root, "docs") : root,
        { recursive: true },
      )
      for (const file of await readdir(root, { recursive: true }))
        if (file.endsWith(".fixture")) await rename(join(root, file), join(root, file.slice(0, -8)))
      const scope = from === "docusaurus" ? "docs" : "kb"
      const input = { from, source: example.source, sourceBasePath: example.base, scope }
      const plan = await migrateDocumentation(root, input)
      assert.deepEqual([plan.summary.pages, plan.summary.ready], example.counts)
      assert.ok(plan.diagnostics.some((f) => f.code === example.loss && f.line && f.source))
      await applyMigration(root, { ...input, expectedPlan: plan.planRevision })
      await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
      await writeFile(
        join(root, "docs.config.ts"),
        'import {migratedRedirects,migratedNavigation} from "./content/pages/' +
          scope +
          '/redirects.ts";export default {redirects:migratedRedirects,site:{navigation:{views:{sidebar:migratedNavigation}}}}',
      )
      const built = await buildSite(root)
      const site = join(root, built.directory)
      const manifest = JSON.parse(await readFile(join(site, "manifest.json"), "utf8")) as {
        documents: { route: string; title: string; description?: string }[]
        navigationViews: { name: string; nodes: NavigationNode[] }[]
      }
      assert.equal(manifest.documents.length, plan.summary.ready)
      const ready = plan.pages.filter(
        (page) => !plan.skipped.some((entry) => entry.file === page.file),
      )
      for (const page of ready) {
        const output = manifest.documents.find(
          (entry: { route: string }) => entry.route === page.route,
        )
        assert.equal(output?.title, page.title)
        assert.equal(output?.description, page.description)
        if (page.oldUrl + "/" !== page.route) {
          const legacy = await readFile(join(site, page.oldUrl, "index.html"), "utf8")
          assert.ok(legacy.includes('rel="canonical" href="' + page.route + '"'))
        }
      }
      const sample = ready.find((page) => page.oldUrl === example.url)!
      assert.equal(sample.title, example.title)
      const html = await readFile(join(site, sample.route, "index.html"), "utf8")
      if (example.anchor) assert.ok(html.includes('id="' + example.anchor + '"'))
      assert.ok(
        manifest.navigationViews
          .find((v: { name: string }) => v.name === "sidebar")!
          .nodes.some((n: { title: string }) => n.title === example.group),
      )
      if (from === "mintlify") {
        const view = manifest.navigationViews.find((v: { name: string }) => v.name === "sidebar")!
        const community = view.nodes.find((n: { title: string }) => n.title === "Community")!
        const governance = community.children.find(
          (n: { title: string }) => n.title === "Governance",
        )!
        assert.deepEqual(
          governance.children.map((child: { route: string }) => child.route),
          ["governance", "sep-guidelines", "working-interest-groups", "antitrust"].map(
            (id) => "/kb/community/" + id + "/",
          ),
        )
        const communication = await readFile(
          join(site, "kb/community/communication/index.html"),
          "utf8",
        )
        assert.ok(
          communication.includes('href="/kb/community/governance/#current-core-maintainers"'),
        )
      }
      if (from === "nextra") assert.ok(html.includes("https://nextra.site"))
    },
  )

test("literal native components retain their contents and lines while fenced examples and shadowed bindings survive", async () => {
  const { inspectMdx } = await import("@docs-sdk-dev/core")
  const { starlightComponents, mintlifyComponents } =
    await import("../packages/cli/src/framework-migration.ts")
  const options = { sourceRanges: true, lineOffset: 4 }
  const mint = [
    "import { Danger } from './host'",
    "",
    "<Tip>Save this.</Tip>",
    "",
    "<Danger>Host provided.</Danger>",
    "",
    "```mdx",
    "<Tip>Example.</Tip>",
    "```",
  ].join("\n")
  const diagnostics: import("../packages/cli/src/migrate.ts").MigrationDiagnostic[] = []
  assert.equal(
    mintlifyComponents(mint, inspectMdx(mint, options), "source.mdx", diagnostics),
    mint.replace("<Tip>Save this.</Tip>", '<Callout type="tip">Save this.</Callout>'),
  )
  assert.deepEqual(
    diagnostics.map((row) => row.line),
    [7],
  )
  const star = [
    "import { Steps } from '@astrojs/starlight/components'",
    "",
    "<Steps>",
    "",
    "1. Read the guide.",
    "",
    "</Steps>",
  ].join("\n")
  assert.equal(
    starlightComponents(star, inspectMdx(star, options), 4, "guide.mdx", diagnostics),
    "\n\n\n\n1. Read the guide.\n\n",
  )
})

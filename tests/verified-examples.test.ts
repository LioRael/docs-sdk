import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { createRequire } from "node:module"
import { canonicalJson } from "@docs-sdk-dev/core"
import { capture, digest, snapshotSourceMap } from "../packages/node/src/project.ts"
import { buildSite } from "../packages/site/src/build.ts"
import { exampleOutcome } from "@docs-sdk-dev/solid/verified-examples"
import { compileWebPublication, writeWebPublication } from "../packages/node/src/web-publication.ts"
import {
  openWebPublicationView,
  type WebPublication,
} from "../packages/node/src/web-publication-reader.ts"
import { defineAccess } from "@docs-sdk-dev/core/access"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { DocumentContent } from "@docs-sdk-dev/react/content"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createPublishedDocumentPresenter } from "@docs-sdk-dev/web/runtime"
import { DocsPage } from "@docs-sdk-dev/react/server"
import { verifiedExamplesTheme as reactVerifiedExamplesTheme } from "@docs-sdk-dev/react/verified-examples"

test("an example's outcome needs every variant to pass, and any failure fails it", () => {
  const variant = (status: "passed" | "failed" | "stale" | "unverified") => ({
    context: {},
    status,
    checks: [],
  })
  assert.equal(exampleOutcome([variant("passed"), variant("passed")]), "passed")
  assert.equal(exampleOutcome([variant("passed"), variant("unverified")]), "unverified")
  assert.equal(exampleOutcome([variant("stale"), variant("failed")]), "failed")
})

test("verifiedExamplesTheme shows recorded example checks, and the default theme shows none", async (t) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/verified-examples-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const put = async (file: string, text: string) => {
    await mkdir(join(root, file, ".."), { recursive: true })
    await writeFile(join(root, file), text)
  }
  await put("package.json", '{"type":"module"}')
  await put(
    "docs.inputs.json",
    JSON.stringify({ schemaVersion: 1, include: ["report.json", "sample.ts"] }),
  )
  await put("sample.ts", "export default () => 42")
  await put(
    "docs.config.ts",
    `import { defineExample } from "@docs-sdk-dev/core"
import { exampleVerificationSource } from "@docs-sdk-dev/cli/example-verification"
const examples = [defineExample({ id: "demo", markdown: "Demo", verify: { types: true }, variants:
  ["react", "solid"].map(framework => ({ when: { framework }, execution: { framework }, source: "sample.ts" })) })]
export default {
  examples,
  sources: [exampleVerificationSource({ examples, report: "report.json" })],
  dimensions: { locale: { values: ["en", "fr"], default: "en" } },
  urls: { editions: "values", omitDefaults: true },
}`,
  )
  await put("content/pages/guide/demo.mdx", '# Demo\n\n<Playground ref="demo" />\n')
  await put(
    "content/pages/guide/@locale=fr/demo.mdx",
    '# Démonstration\n\n<Playground ref="demo" />\n',
  )
  await put("site/labels/fr.json", JSON.stringify({ exampleVerified: "Contrôles confirmés" }))

  const themePath = "content/pages/guide/_theme.tsx"
  const theme = (show?: string) =>
    put(
      themePath,
      `import { defineTheme } from "@docs-sdk-dev/solid/theme"
import { verifiedExamplesTheme } from "@docs-sdk-dev/solid/verified-examples"
export default defineTheme({ extends: verifiedExamplesTheme(${show ?? ""}) })`,
    )
  const report = async (frameworks: readonly string[]) => {
    const snapshot = await capture(root)
    const software = { node: process.versions.node }
    const environment = { ...software, platform: process.platform, arch: process.arch }
    const environmentDigest = digest(canonicalJson(environment))
    await put(
      "report.json",
      JSON.stringify({
        schemaVersion: 1,
        snapshotRevision: snapshot.revision,
        inputs: snapshotSourceMap(snapshot),
        software,
        validator: {
          id: "docs-sdk/verify-examples",
          version: (
            createRequire(import.meta.url)("../packages/cli/package.json") as { version: string }
          ).version,
        },
        environmentDigest: digest(
          canonicalJson({
            platform: process.platform,
            arch: process.arch,
            software,
            environments: frameworks.map(() => environmentDigest),
          }),
        ),
        examples: frameworks.map((framework) => ({
          id: "demo",
          context: { framework },
          source: "sample.ts",
          export: "default",
          framework,
          verify: { types: true },
          checks: [{ kind: "types", status: "passed", detail: "Checked." }],
          environment,
          environmentDigest,
        })),
      }),
    )
  }
  const page = async () => {
    const { directory } = await buildSite(root)
    return readFile(join(root, directory, "guide/demo/index.html"), "utf8")
  }

  await theme()
  await report(["react", "solid"])
  const initial = await buildSite(root)
  const verified = await readFile(join(root, initial.directory, "guide/demo/index.html"), "utf8")
  assert.match(
    verified,
    /data-docs-example-status="demo"[^>]*data-status="passed"|data-status="passed"[^>]*data-docs-example-status="demo"/,
  )
  assert.match(verified, /<span class="docs-example-badge">Verified<\/span>/)
  assert.match(
    verified,
    new RegExp(`Checked types · with node ${process.versions.node.replaceAll(".", "\\.")}`),
  )

  // React hosts read the same record from the publication and render the same badge after the example.
  const publication = await compileWebPublication(root)
  const document = publication.documents.find((item) => item.route === "/guide/demo/")!
  const artifact = document.sections
    .flatMap((section) => section.artifacts)
    .find((item) => item.exampleVerifications)
  assert.deepEqual(
    artifact?.exampleVerifications?.demo?.map((item) => [item.context.framework, item.status]),
    [
      ["react", "passed"],
      ["solid", "passed"],
    ],
  )
  const react = renderToStaticMarkup(
    createElement(DocumentContent, {
      document,
      ExampleStatus: reactVerifiedExamplesTheme().ExampleStatus,
    }),
  )
  assert.match(
    react,
    /data-docs-example-name="demo"[\s\S]*<p class="docs-example-status" data-status="passed" data-docs-example-status="demo"><span class="docs-example-badge">Verified<\/span>/,
  )
  assert.equal(react.match(/docs-example-status"/g)?.length, 1, "one badge per example")
  assert.doesNotMatch(
    renderToStaticMarkup(createElement(DocumentContent, { document })),
    /docs-example-status/,
    "a React theme without the plugin shows no badge",
  )

  const localizedSite = await readFile(
    join(root, initial.directory, "fr/guide/demo/index.html"),
    "utf8",
  )
  assert.match(localizedSite, /<span class="docs-example-badge">Contrôles confirmés<\/span>/)
  const localized = publication.documents.find((item) => item.route === "/fr/guide/demo/")!
  const presented = createPublishedDocumentPresenter(publication.manifest)(localized)
  const localizedReact = renderToStaticMarkup(
    createElement(DocsPage, {
      page: {
        ...presented,
        document: localized,
        themeLabels: createCompiledPublication(publication).readLabels(presented.locale),
      },
      theme: reactVerifiedExamplesTheme({
        labels: { fr: { exampleChecks: "Exécution des {checks}" } },
      }),
    }),
  )
  assert.match(localizedReact, /<span class="docs-example-badge">Contrôles confirmés<\/span>/)
  assert.match(localizedReact, /Exécution des types/)

  await report(["react"])
  assert.doesNotMatch(
    await page(),
    /docs-example-status/,
    "an unverified variant hides the badge by default",
  )
  await theme('{ show: ["passed", "unverified"] }')
  await report(["react"])
  assert.match(await page(), /<span class="docs-example-badge">Not verified<\/span>/)

  await rm(join(root, themePath))
  assert.doesNotMatch(await page(), /docs-example-status/, "the default theme shows no badge")
})

test("native publications attach verification variants from each authorized view", async (t) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/verified-example-access-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(join(root, "sample.ts"), "export default () => 42")
  await writeFile(
    join(root, "content/pages/guide/demo.mdx"),
    '# Example\n\n<Playground ref="demo" />\n',
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineExample } from "@docs-sdk-dev/core"
import { defineAccess } from "@docs-sdk-dev/core/access"

const receipt = (framework, status, access) => ({
  id: "example:demo",
  type: "example",
  context: { framework },
  data: { status, checks: [{ kind: "types", status }] },
  provenance: [],
  access,
})

export default {
  access: defineAccess({ context: () => false, policies: { member: (signedIn) => signedIn } }),
  examples: [defineExample({ id: "demo", markdown: "Demo", source: "sample.ts" })],
  entities: [receipt("solid", "passed"), receipt("react", "failed", ["member"])],
}`,
  )
  const privateOutput = ".docs-sdk/server.json"
  const release = await writeWebPublication(root, undefined, undefined, { privateOutput })
  const publicPublication = JSON.parse(await readFile(release.file, "utf8")) as WebPublication
  assert.equal(publicPublication.accessRequired, true)
  const variants = (publication: WebPublication) =>
    publication.documents
      .flatMap((document) => document.sections)
      .flatMap((section) => section.artifacts)
      .flatMap((artifact) => artifact.exampleVerifications?.demo ?? [])
      .map(({ context, status }) => [context.framework, status])
      .sort(([left], [right]) => String(left).localeCompare(String(right)))
  assert.deepEqual(variants(publicPublication), [["solid", "passed"]])
  const authorized = await openWebPublicationView(
    join(root, privateOutput),
    defineAccess({ context: () => true, policies: { member: (signedIn) => signedIn } }),
    new Request("https://docs.example/guide/demo/"),
    release.buildRevision,
  )
  assert.deepEqual(variants(authorized), [
    ["react", "failed"],
    ["solid", "passed"],
  ])
})

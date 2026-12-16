import { projectReadingChoices } from "@docs-sdk-dev/reader"
import { check } from "../packages/cli/src/check.js"
import { diagnose } from "../packages/cli/src/diagnostics.js"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import test from "node:test"
import {
  fromNavigation,
  planAccessView,
  publicAccessView,
  requestAccessView,
  type Document,
} from "@docs-sdk-dev/core"
import { defineAccess } from "@docs-sdk-dev/core/access"
import {
  createDimensionRuntime,
  createPersistenceRuntime,
  type Manifest,
} from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/site/src/build.ts"
import { capture, loadProject } from "../packages/node/src/project.ts"

test("a discovered navigation view supplies stable published choices and removed preferences recover", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/derived-dimensions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const put = async (path: string, value: string) => {
    const file = join(root, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, value)
  }
  let defaults = "products/guide"
  const config = () =>
    put(
      "docs.config.ts",
      `import { defineDimensions, fromNavigation } from "@docs-sdk-dev/core"
      export default { dimensions: defineDimensions({
        product: {
          kind: "preference", values: fromNavigation("products", { role: "product" }),
          persistence: "local", default: ${JSON.stringify(defaults)}, url: false,
        },
      }) }`,
    )
  const navigation = (other: string) =>
    put(
      "content/navigation/products.navigation.ts",
      `import { defineNavigation, nav } from "@docs-sdk-dev/core"
      export default defineNavigation([
        nav.group("Guide name", [nav.directory("guide")], { id: "guide", role: "product" }),
        ${other}
      ])`,
    )
  const inspect = async () => loadProject(root, await capture(root))
  await config()
  await put("content/pages/guide/start.md", "# Guide")
  await put("content/pages/other/start.md", "# Other")
  await navigation(
    'nav.group("Other name", [nav.directory("other")], { id: "other", role: "product" })',
  )
  await buildSite(root)
  const manifest = async (): Promise<Manifest> =>
    JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8")) as Manifest
  const before = await manifest()
  assert.deepEqual(projectReadingChoices(before.dimensionDeclarations)?.product?.values, [
    "products/guide",
    "products/other",
  ])
  assert.ok(before.navigationViews?.[0]?.nodes.some(({ id }) => id === "products/other"))
  assert.doesNotMatch(
    JSON.stringify(projectReadingChoices(before.dimensionDeclarations)),
    /from|role/,
  )
  assert.equal(Object.hasOwn(before, "derivedDimensionSources"), false)

  await navigation("")
  await buildSite(root)
  const after = await manifest()
  assert.deepEqual(projectReadingChoices(after.dimensionDeclarations)?.product?.values, [
    "products/guide",
  ])
  const runtime = createDimensionRuntime(after, {
    persistence: createPersistenceRuntime({
      projectId: "docs",
      adapters: [
        {
          id: "local",
          read: () => JSON.stringify({ version: 1, value: "products/other" }),
          write: () => undefined,
          remove: () => undefined,
        },
      ],
    }),
  })
  const result = runtime.inspect({ scope: "guide", id: "start" })
  assert.equal(result.effective.product, "products/guide")

  defaults = "products/unknown"
  await config()
  await assert.rejects(inspect(), { code: "DOCS_DIMENSION_VALUES_INVALID", message: /Default/ })
  defaults = "products/guide"
  await config()
  await navigation(
    'nav.group("Conditional", [nav.directory("other")], { id: "other", role: "product", context: { product: "products/guide" } })',
  )
  await assert.rejects(inspect(), {
    code: "DOCS_DIMENSION_VALUES_INVALID",
    message: /unconditional/,
  })
  await navigation('nav.group("Empty", [], { id: "empty", role: "product" })')
  await assert.rejects(check(root), { code: "DOCS_DIMENSION_VALUES_INVALID" })
  assert.ok(
    (await diagnose(root)).diagnostics.some(({ code }) => code === "DOCS_DIMENSION_VALUES_INVALID"),
  )
  await assert.rejects(buildSite(root), {
    code: "DOCS_DIMENSION_VALUES_INVALID",
    message: /published edition: products\/empty/,
  })
  await rm(join(root, "content/navigation/products.navigation.ts"))
  await assert.rejects(inspect(), { code: "DOCS_DIMENSION_VALUES_INVALID", message: /Unknown/ })

  await put(
    "docs.config.ts",
    `export default { dimensions: {
    product: { kind: "preference", values: { from: "collection", id: "products" } },
  } }`,
  )
  await assert.rejects(inspect(), {
    code: "DOCS_DIMENSION_VALUES_INVALID",
    location: { source: "docs.config.ts", field: "dimensions.product.values" },
  })
})

test("serialized resource dependencies filter by the authorized projection, including legacy access receipts", async () => {
  const access = defineAccess({
    context: (request) => request.headers.get("authorization"),
    policies: { member: (token) => token === "member" },
  })
  const document = (id: string, rules?: Document["access"]): Document => ({
    key: id,
    route: `/guide/${id}/`,
    identity: { scope: "guide", id, dimensions: {} },
    title: id,
    mode: "markdown",
    omitted: [],
    sections: [],
    provenance: [],
    access: rules,
  })
  const documents = [document("public"), document("private", ["member"])]
  const plan = planAccessView(documents, { access })!
  plan.dimensionDeclarations = [
    {
      owner: { kind: "project" },
      source: "docs.config.ts",
      definitions: {
        product: {
          kind: "preference",
          values: ["products/private", "products/public"],
          default: "products/private",
        },
        theme: {
          kind: "preference",
          values: ["light", "dark"],
          default: "light",
          when: { product: "products/private" },
        },
      },
    },
  ]
  plan.navigationViews = [
    {
      name: "products",
      context: {},
      reads: [],
      nodes: documents.map((page) => ({
        id: `products/${page.key}`,
        title: page.title,
        kind: "product",
        children: [
          {
            id: `products/${page.key}/page`,
            kind: "document",
            title: page.title,
            route: page.route,
            document: page.key,
          },
        ],
      })),
    },
  ]

  plan.derivedDimensionSources = { product: fromNavigation("products", { role: "product" }) }
  const serialized = JSON.parse(JSON.stringify(plan)) as typeof plan
  const publicView = publicAccessView(serialized, documents)
  const publicChoices = projectReadingChoices(publicView.dimensionDeclarations)
  assert.doesNotMatch(JSON.stringify(publicView.dimensionDeclarations), /products\/private/)
  const publicRuntime = createDimensionRuntime(publicView)
  assert.equal(
    publicRuntime.inspect(documents[0]!.identity, {
      requested: { product: "products/private", theme: "dark" },
    }).effective.theme,
    undefined,
  )
  assert.deepEqual(
    publicView.documents.map(({ key }) => key),
    ["public"],
  )
  publicRuntime.dispose()
  assert.deepEqual(publicChoices, {
    product: { values: ["products/public"], default: "products/public" },
    theme: { values: ["light", "dark"], default: "light" },
  })
  const request = new Request("https://docs.example.test", { headers: { authorization: "member" } })
  const privateView = await requestAccessView(serialized, documents, access, request)
  const memberRuntime = createDimensionRuntime(privateView)
  assert.equal(
    memberRuntime.inspect(documents[1]!.identity, {
      requested: { product: "products/private", theme: "dark" },
    }).effective.theme,
    "dark",
  )
  memberRuntime.dispose()
  assert.deepEqual(
    projectReadingChoices(privateView.dimensionDeclarations),
    projectReadingChoices(plan.dimensionDeclarations),
  )

  delete serialized.derivedDimensionSources
  serialized.derivedDimensionViews = { product: { view: "products", role: "product" } }
  assert.deepEqual(
    projectReadingChoices(publicAccessView(serialized, documents).dimensionDeclarations),
    publicChoices,
  )
})

import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { createProjectionCache, documentMarkdown } from "@docs-sdk-dev/core"
import {
  capture,
  createPageAssemblyCache,
  projectDeclarations,
  loadProject,
  project,
} from "@docs-sdk-dev/node/internal/project"
import { createReader } from "@docs-sdk-dev/reader"
import { createSearch, type SearchIndex } from "@docs-sdk-dev/reader/search"
import { buildSite } from "../packages/cli/src/operations.ts"
import { expandRouteParameters } from "../packages/node/src/route-parameters.ts"

test("dynamic directories publish only valid parent bindings and retain identity when a slug changes", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/route-parameters-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const products = "content/products/[product]"
  const versions = products + "/[version]"
  const symbols = versions + "/api/[symbol]"
  async function put(file: string, content: string | object) {
    const full = join(root, file)
    await mkdir(dirname(full), { recursive: true })
    await writeFile(full, typeof content === "string" ? content : JSON.stringify(content))
  }
  async function productMetadata(alias: string) {
    return put(products + "/_meta.json", {
      params: { product: [{ key: "kit", slug: alias }, "cli"] },
    })
  }
  await productMetadata("ui")
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await put("package.json", { type: "module" })
  await put(versions + "/_meta.json", { params: { version: { source: "./source.ts" } } })
  await put(
    versions + "/source.ts",
    `
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource(({ routeParameters }) => {
      if (!Object.isFrozen(routeParameters)) throw new Error("Route parameters must be immutable.")
      if (routeParameters.product === "kit") return [{ id: "v1", title: "Version one", data: {} }]
      if (routeParameters.product === "cli") return [{ id: "v2", slug: "v3", title: "Version three", data: {} }]
      throw new Error("Unexpected product")
    })
  `,
  )
  await put(symbols + "/_meta.json", { params: { symbol: { source: "./source.ts" } } })
  await put(
    symbols + "/source.ts",
    `
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource(({ routeParameters }) => {
      if (routeParameters.product === "kit" && routeParameters.version === "v1")
        return [{ id: "button", title: "Button", data: {} }]
      if (routeParameters.product === "cli" && routeParameters.version === "v2")
        return [{ id: "init", title: "Init", data: {} }]
      throw new Error("Unexpected route binding")
    })
  `,
  )
  await put(versions + "/value.json", { projectName: "Toolkit" })
  await put(versions + "/index.md", "# Overview\n\n[Install](./installation.md)")
  await put(
    versions + "/installation.md",
    "# Install\n\n{{projectName}} {{resource.route#params.product}}",
  )
  await put(symbols + "/index.md", "# API\n\nSelected {{resource.route#params.symbol}}")
  const projections = createProjectionCache()
  async function compile() {
    const snapshot = await capture(root)
    return project(snapshot, await loadProject(root, snapshot), undefined, projections).compile()
  }
  const docs = await compile()
  assert.deepEqual(docs.map(({ route }) => route).sort(), [
    "/products/cli/v3/",
    "/products/cli/v3/api/init/",
    "/products/cli/v3/installation/",
    "/products/ui/v1/",
    "/products/ui/v1/api/button/",
    "/products/ui/v1/installation/",
  ])
  const ui = docs.find(({ route }) => route === "/products/ui/v1/")!
  assert.equal(ui.navigationDirectory ?? ui.identity.scope, "products/kit/v1")
  const cli = docs.find(({ route }) => route === "/products/cli/v3/")!
  assert.equal(cli.navigationDirectory ?? cli.identity.scope, "products/cli/v2")
  assert.match(documentMarkdown(cli), /\[Install\]\(\/products\/cli\/v3\/installation\/\)/)
  assert.match(documentMarkdown(ui), /\[Install\]\(\/products\/ui\/v1\/installation\/\)/)
  assert.match(
    documentMarkdown(docs.find(({ route }) => route === "/products/ui/v1/installation/")!),
    /Toolkit kit/,
  )
  await productMetadata("web-ui")
  const renamed = (await compile()).find(({ route }) => route === "/products/web-ui/v1/")
  assert.deepEqual(renamed?.identity, ui.identity)
  assert.equal(renamed?.key, ui.key)
})

test("a leaf Source enumerates complete tuples and publishes sibling pages from the same records", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/route-tuples-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const leaf = "content/catalog/[product]/[release]"
  await mkdir(join(root, leaf), { recursive: true })
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(join(root, leaf, "_meta.json"), '{"routeTuples":{"source":"./source.ts"}}')
  await writeFile(
    join(root, leaf, "source.ts"),
    `
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    let calls = 0
    export default inlineSource(({ routeParameters }) => {
      if (Object.keys(routeParameters).length || ++calls > 1) throw new Error("Expected one unrestricted tuple enumeration.")
      return [
        { id: "ui-one", title: "UI one", data: { params: { product: { key: "kit", slug: "ui" }, release: "v1" } } },
        { id: "cli-two", title: "CLI two", data: { params: { product: "cli", release: "v2" } } },
      ]
    })
  `,
  )
  await writeFile(
    join(root, leaf, "index.md"),
    "# Release\n\nRead the [install guide](./install.md).",
  )
  await writeFile(
    join(root, leaf, "install.md"),
    "# Install\n\nEdition {{resource.route#params.release}}.",
  )
  const snapshot = await capture(root)
  const docs = await project(snapshot, await loadProject(root, snapshot)).compile()
  assert.deepEqual(docs.map(({ route }) => route).sort(), [
    "/catalog/cli/v2/",
    "/catalog/cli/v2/install/",
    "/catalog/ui/v1/",
    "/catalog/ui/v1/install/",
  ])
  assert.match(
    documentMarkdown(docs.find(({ route }) => route === "/catalog/ui/v1/")!),
    /\/catalog\/ui\/v1\/install\//,
  )
})

test("an explicit route edition controls URL placement while preserving one document identity", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/route-editions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const versions = join(root, "content/reference/[release]")
  await mkdir(versions, { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    `
    export default { dimensions: { version: { kind: "edition", values: ["v1", "v2"], default: "v1" } } }
  `,
  )
  await writeFile(
    join(versions, "_meta.json"),
    JSON.stringify({
      params: {
        release: { dimension: "version", values: ["v1", { key: "v2", slug: "current" }] },
      },
    }),
  )
  await writeFile(join(versions, "index.md"), "# Reference\n\nRead the [setup guide](./setup.md).")
  await writeFile(
    join(versions, "setup.md"),
    "# Setup\n\nEdition {{resource.route#params.release}}.",
  )
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const docs = await project(snapshot, definition).compile()
  assert.deepEqual(docs.map(({ route }) => route).sort(), [
    "/reference/current/",
    "/reference/current/setup/",
    "/reference/v1/",
    "/reference/v1/setup/",
  ])
  const v1 = docs.find(({ route }) => route === "/reference/v1/setup/")!
  const v2 = docs.find(({ route }) => route === "/reference/current/setup/")!
  assert.deepEqual(v1.identity, { scope: "reference", id: "setup", dimensions: { version: "v1" } })
  assert.deepEqual(v2.identity, { scope: "reference", id: "setup", dimensions: { version: "v2" } })
  assert.match(
    documentMarkdown(docs.find(({ route }) => route === "/reference/current/")!),
    /\/reference\/current\/setup\//,
  )
  await writeFile(
    join(root, "project.d.ts"),
    projectDeclarations({ snapshot, definition, documents: docs }),
  )
  await writeFile(
    join(root, "check.ts"),
    `
    import type { DocumentRouteParams, RouteParameters } from "./project"
    const exact: RouteParameters<"/reference/current/setup/"> = { release: "v2" }
    const old: RouteParameters<"/reference/v1/setup/"> = { release: "v1" }
    const generic: DocumentRouteParams<"reference/setup"> = old
    // @ts-expect-error The path uses an alias, the stable parameter is v2.
    const wrongAlias: RouteParameters<"/reference/current/setup/"> = { release: "current" }
    // @ts-expect-error The current route cannot take the old edition.
    const wrongEdition: RouteParameters<"/reference/current/setup/"> = old
    // @ts-expect-error The previous path is represented by its own published route.
    type InvalidRoute = RouteParameters<"/reference/v2/setup/">
  `,
  )
  const result = spawnSync(
    process.execPath,
    [
      resolve("node_modules/typescript-native/bin/tsc"),
      "--ignoreConfig",
      "--strict",
      "--noEmit",
      join(root, "check.ts"),
    ],
    { cwd: root, encoding: "utf8" },
  )
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test("route tuples enumerate an edition parameter whose declaration maps it to a dimension", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/route-tuple-editions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const leaf = "content/catalog/[product]/[release]"
  async function put(file: string, content: string | object) {
    await mkdir(dirname(join(root, file)), { recursive: true })
    await writeFile(
      join(root, file),
      typeof content === "string" ? content : JSON.stringify(content),
    )
  }
  const tuples = (current: string) =>
    put(
      leaf + "/source.ts",
      `
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource(() => [
      { id: "kit-one", title: "Kit one", data: { params: { product: { key: "kit", slug: "ui" }, release: "v1" } } },
      { id: "kit-two", title: "Kit two", data: { params: { product: { key: "kit", slug: "ui" }, release: { key: "v2", slug: "${current}" } } } },
      { id: "cli-two", title: "CLI two", data: { params: { product: "cli", release: "v2" } } },
    ])
  `,
    )
  await put("package.json", { type: "module" })
  await put(
    "docs.config.ts",
    'export default { dimensions: { version: { kind: "edition", values: ["v1", "v2"], default: "v2" } } }',
  )
  await put(leaf + "/_meta.json", {
    routeTuples: { source: "./source.ts" },
    params: { release: { dimension: "version" } },
  })
  await tuples("current")
  await put(leaf + "/index.md", "# Release\n\nRead the [install guide](./install.md).")
  await put(
    leaf + "/install.md",
    "# Install\n\nCalibrate {{resource.route#params.product}} edition {{resource.route#params.release}}.",
  )
  const cache = createPageAssemblyCache()
  async function compile() {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    const warm = await project(snapshot, definition, undefined, undefined, cache).compile()
    assert.deepEqual(warm, await project(snapshot, definition).compile())
    return warm
  }
  const docs = await compile()
  assert.deepEqual(docs.map(({ route }) => route).sort(), [
    "/catalog/cli/v2/",
    "/catalog/cli/v2/install/",
    "/catalog/ui/current/",
    "/catalog/ui/current/install/",
    "/catalog/ui/v1/",
    "/catalog/ui/v1/install/",
  ])
  const install = (route: string) => docs.find((document) => document.route === route)!
  const v1 = install("/catalog/ui/v1/install/")
  const v2 = install("/catalog/ui/current/install/")
  assert.deepEqual(v1.identity, {
    scope: "catalog/kit",
    id: "install",
    dimensions: { version: "v1" },
  })
  assert.deepEqual(v2.identity, {
    scope: "catalog/kit",
    id: "install",
    dimensions: { version: "v2" },
  })
  assert.match(documentMarkdown(v2), /Calibrate kit edition v2\./)
  assert.match(
    documentMarkdown(install("/catalog/ui/current/")),
    /\/catalog\/ui\/current\/install\//,
  )

  await buildSite(root)
  const files = join(root, "dist/site")
  const reader = createReader(
    JSON.parse(await readFile(join(files, "manifest.json"), "utf8")),
    (path) => readFile(join(files, path), "utf8"),
  )
  const resolved = reader.resolve(v1.identity)
  assert.equal(resolved.status === "exact" && resolved.value.route, "/catalog/ui/v1/install/")
  assert.deepEqual(reader.resolve({ ...v1.identity, dimensions: {} }), {
    status: "unsupported-context",
    available: [{ version: "v1" }, { version: "v2" }],
  })
  const routed = reader.route("/catalog/ui/current/install/")
  assert.deepEqual(routed.status === "document" && routed.document.identity, v2.identity)
  assert.match((await reader.read(v1.identity))!.markdown, /Calibrate kit edition v1\./)
  for (const [edition, route] of [
    [v1, "/catalog/ui/v1/install/"],
    [v2, "/catalog/ui/current/install/"],
  ] as const) {
    const current = reader.navigation(edition.identity)?.current
    assert.equal(current?.id, "document:catalog/kit/install")
    assert.equal(current?.route, route)
  }
  const search = createSearch(
    JSON.parse(await readFile(join(files, "search.json"), "utf8")) as SearchIndex,
  )
  assert.deepEqual(
    search
      .query("calibrate", { context: { version: "v1" } })
      .results.map(({ route, context }) => [route, context]),
    [["/catalog/ui/v1/install/#body", { version: "v1" }]],
  )

  await tuples("latest")
  const renamed = (await compile()).find(({ route }) => route === "/catalog/ui/latest/install/")
  assert.deepEqual(renamed?.identity, v2.identity)
  assert.equal(renamed?.key, v2.key)
})

test("an edition route parameter can sit above the leaf that owns the tuples", () => {
  const leaf = "content/docs/[release]/[product]"
  const expanded = expandRouteParameters(
    [
      {
        path: "content/docs/_meta.json",
        text: '{"params":{"release":{"dimension":"version"}}}',
      },
      { path: leaf + "/_meta.json", text: '{"routeTuples":{"source":"./source.ts"}}' },
      { path: leaf + "/index.md", text: "# Product" },
    ],
    () => [
      {
        key: "a",
        slug: "a",
        parameters: { release: { key: "V1.0", slug: "v1.0" }, product: "kit" },
      },
      { key: "b", slug: "b", parameters: { release: { key: "V2.0", slug: "v2" }, product: "kit" } },
    ],
  ).filter(({ path }) => path.endsWith(".md"))
  assert.deepEqual(
    expanded.map(({ path, parameterPath, routeParameters, routeDimensions }) => ({
      path,
      parameterPath,
      routeParameters,
      routeDimensions,
    })),
    [
      {
        path: "content/docs/kit/index.md",
        parameterPath: "content/docs/v1.0/kit/index.md",
        routeParameters: { release: "V1.0", product: "kit" },
        routeDimensions: { version: "V1.0" },
      },
      {
        path: "content/docs/kit/index.md",
        parameterPath: "content/docs/v2/kit/index.md",
        routeParameters: { release: "V2.0", product: "kit" },
        routeDimensions: { version: "V2.0" },
      },
    ],
  )
})

test("route tuples reject a second enumeration and unenumerated or duplicate edition parameters", () => {
  const leaf = "content/catalog/[product]/[release]"
  const expand = (meta: Record<string, object>) =>
    expandRouteParameters(
      [
        ...Object.entries(meta).map(([folder, value]) => ({
          path: folder + "/_meta.json",
          text: JSON.stringify(value),
        })),
        { path: leaf + "/index.md", text: "# Release" },
      ],
      () => [{ key: "kit", slug: "kit", parameters: { product: "kit", release: "v1" } }],
    )
  const tuples = { source: "./source.ts" }
  assert.throws(
    () =>
      expand({
        [leaf]: {
          routeTuples: tuples,
          params: { release: { dimension: "version", values: ["v1"] } },
        },
      }),
    {
      code: "DOCS_ROUTE_PARAMETERS",
      message: /Route tuples already enumerate \[release\]/,
      location: { source: leaf + "/_meta.json", field: "params.release" },
    },
  )
  assert.throws(
    () =>
      expand({
        "content/catalog/[product]": { params: { product: { source: "./products.ts" } } },
        [leaf]: { routeTuples: tuples },
      }),
    { code: "DOCS_ROUTE_PARAMETERS", message: /Route tuples already enumerate \[product\]/ },
  )
  assert.throws(
    () =>
      expand({
        "content/catalog": { params: { product: { dimension: "version" } } },
        [leaf]: { routeTuples: tuples, params: { release: { dimension: "version" } } },
      }),
    { code: "DOCS_ROUTE_PARAMETERS", message: /Multiple parameters bind the same dimension/ },
  )
  assert.throws(
    () =>
      expand({
        "content/catalog/[product]": { params: { product: ["kit"] } },
        [leaf]: { params: { release: { dimension: "version" } } },
      }),
    { code: "DOCS_ROUTE_PARAMETERS", message: /Declare a finite list for \[release\]/ },
  )
})

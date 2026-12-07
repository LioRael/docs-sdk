import assert from "node:assert/strict"
import { once } from "node:events"
import { createServer as createHttpServer } from "node:http"
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import test, { type TestContext } from "node:test"
import { build, createServer } from "vite"
import { buildSite } from "@docs-sdk-dev/site/build"
import { serveDev } from "@docs-sdk-dev/site/dev"
import { docsPlugin } from "@docs-sdk-dev/vite"

async function fixture(t: TestContext, prefix: string) {
  const parent = resolve(".docs-sdk")
  await mkdir(parent, { recursive: true })
  const root = await mkdtemp(join(parent, prefix))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  return root
}

test("Site Vite plugins are opt-in, phase-aware, and keep the capture cache off", async (t) => {
  const root = await fixture(t, "site-vite-")
  await mkdir(join(root, "content"))
  await mkdir(join(root, "site"))
  await writeFile(join(root, "content/index.md"), "# Vite Site")
  await writeFile(join(root, "vite.config.ts"), 'throw Error("The Site loaded the host config")')
  await writeFile(
    join(root, "site/theme.tsx"),
    `
    declare const __FIXTURE_LABEL__: string
    export default { Header: () => <header>{__FIXTURE_LABEL__}</header> }
  `,
  )
  const config = join(root, "docs.config.ts")
  const configure = (label: string) => `
    import { defineConfig } from "@docs-sdk-dev/site/config"
    export default defineConfig({
      site: { vite: ({ target }) => ({
        define: { __FIXTURE_LABEL__: JSON.stringify(target) },
        plugins: [{
          name: "site-vite-fixture",
          transform(code, id) {
            if (id.endsWith("/site/theme.tsx")) return code.replaceAll("__FIXTURE_LABEL__", ${JSON.stringify(JSON.stringify(label) + " + __FIXTURE_LABEL__")})
          }
        }]
      }) },
    })
  `
  await writeFile(config, configure("Plugin receipt "))
  const first = await buildSite(root, { ssr: true })
  assert.equal(first.webCache, "off")
  assert.match(first.webCacheReason ?? "", /site\.vite/)
  assert.ok(first.serverDirectory)
  const page = join(root, "dist/site/index.html")
  assert.match(await readFile(page, "utf8"), /Plugin receipt server/)
  await writeFile(config, configure("Changed receipt "))
  const second = await buildSite(root)
  assert.notEqual(second.buildRevision, first.buildRevision)
  assert.match(await readFile(page, "utf8"), /Changed receipt server/)
  await writeFile(config, `export default { site: { vite: { build: { outDir: "outside" } } } }`)
  await assert.rejects(buildSite(root), /Site manages Vite's build setting/)
  await writeFile(
    config,
    `
    export default { site: { vite: { plugins: [{
      name: "wrong-output",
      config: () => ({ build: { outDir: "outside" } }),
    }] } } }
  `,
  )
  await assert.rejects(buildSite(root), /Site manages Vite's build\.outDir setting/)
})

test("Site dev uses its configured proxy on the existing listener", async (t) => {
  const root = await fixture(t, "site-proxy-")
  const upstream = createHttpServer((request, response) => response.end("proxied " + request.url))
  t.after(() => new Promise<void>((done) => upstream.close(() => done())))
  upstream.listen(0, "127.0.0.1")
  await once(upstream, "listening")
  const address = upstream.address()
  assert.ok(address && typeof address === "object")
  await mkdir(join(root, "content"))
  await writeFile(join(root, "content/index.md"), "# Vite Site proxy")
  await writeFile(
    join(root, "docs.config.ts"),
    `
    export default { site: { vite: { server: { proxy: { "/fixture": "http://127.0.0.1:${address.port}" } } } } }
  `,
  )
  const server = await serveDev(root, { port: 0, host: "127.0.0.1", log() {} })
  try {
    assert.equal(
      await (await fetch(server.url + "fixture/hello?value=42")).text(),
      "proxied /fixture/hello?value=42",
    )
    assert.match(await (await fetch(server.url)).text(), /Vite Site proxy/)
  } finally {
    await server.close()
  }
})

test("the host Vite plugin rebuilds docs, emits assets and types, and preserves host build ownership", async (t) => {
  const root = await fixture(t, "host-vite-")
  const docs = join(root, "docs")
  await mkdir(join(docs, "content"), { recursive: true })
  await mkdir(join(docs, "public"), { recursive: true })
  const page = join(docs, "content/index.md")
  await writeFile(page, "# Host Vite guide\n\n## Initial section\n")
  await writeFile(join(docs, "public/fixture.txt"), "public docs resource")
  await writeFile(
    join(root, "index.html"),
    '<main id="host">Host-owned index</main><script type="module" src="/main.js"></script>',
  )
  await writeFile(
    join(root, "main.js"),
    `
    import manifest from "virtual:docs/manifest"
    document.querySelector("#host").textContent = manifest.documents[0].title
  `,
  )
  const viteConfig = () => ({
    root,
    plugins: [docsPlugin({ root: "docs", typegen: true })],
    configFile: false as const,
    logLevel: "silent" as const,
    build: { outDir: "host-output" },
  })
  await build(viteConfig())
  assert.match(await readFile(join(root, "host-output/index.html"), "utf8"), /Host-owned index/)
  assert.equal(
    await readFile(join(root, "host-output/fixture.txt"), "utf8"),
    "public docs resource",
  )
  const assets = await readdir(join(root, "host-output/assets"))
  const bundle = await readFile(
    join(
      root,
      "host-output/assets",
      assets.find((path) => path.endsWith(".js"))!,
    ),
    "utf8",
  )
  assert.match(bundle, /Host Vite guide/)
  const declarations = join(docs, ".docs-sdk/vite-project.d.ts")
  const canonicalDeclarations = join(docs, ".docs-sdk/project.d.ts")
  assert.match(await readFile(declarations, "utf8"), /"guide\/index": "body"/)
  assert.equal(await readFile(canonicalDeclarations, "utf8"), await readFile(declarations, "utf8"))
  const server = await createServer({ ...viteConfig(), server: { host: "127.0.0.1", port: 0 } })
  try {
    await server.listen()
    const main = await server.transformRequest("/main.js")
    const id = main?.code.match(/["'](\/\@id\/__x00__virtual:docs\/manifest)["']/)?.[1]
    assert.ok(id, main?.code)
    const origin = server.resolvedUrls!.local[0]!
    const moduleText = async () => (await fetch(new URL(id, origin))).text()
    assert.match(await moduleText(), /Host Vite guide/)
    await writeFile(page, "# Edited Vite guide\n\n## Changed section\n")
    await waitUntil(async () => /Edited Vite guide/.test(await moduleText()))
    await writeFile(join(docs, "content/new-page.md"), "# Added page")
    await waitUntil(async () =>
      /"guide\/new-page"/.test(await readFile(canonicalDeclarations, "utf8")),
    )
    await waitUntil(async () => /"guide\/new-page"/.test(await readFile(declarations, "utf8")))
    assert.equal(await (await fetch(new URL("fixture.txt", origin))).text(), "public docs resource")
    await writeFile(
      join(docs, "docs.config.ts"),
      `
      import { defineAccess } from "@docs-sdk-dev/core/access"
      export default {
        site: { access: "members" },
        access: defineAccess({
          context: () => ({}),
          policies: { members: () => false },
        }),
      }
    `,
    )
    await waitUntil(async () => (await fetch(new URL(id, origin))).status === 500)
    assert.doesNotMatch(
      await (await fetch(new URL("fixture.txt", origin))).text(),
      /public docs resource/,
    )
    await assert.rejects(build(viteConfig()), /requires runtime access control/)
  } finally {
    await server.close()
  }
})

async function waitUntil(ready: () => Promise<boolean>) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await ready()) return
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.fail("Vite did not invalidate the documentation module")
}

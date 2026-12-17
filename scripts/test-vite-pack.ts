import { installPacked, packedRelease } from "./packed-install.js"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createRequire } from "node:module"
import { pathToFileURL } from "node:url"
import { gzipSync } from "node:zlib"
import { chromium } from "@playwright/test"

const scratch = await mkdtemp(join(await realpath(tmpdir()), "docs-vite-installed-"))
const run = (command: string, args: readonly string[], cwd = process.cwd()) =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] })

try {
  const tarballs = new Map(packedRelease(scratch).map(({ name, file }) => [name, file]))

  for (const framework of ["solid", "react"] as const) {
    const project = join(scratch, framework)
    const packages = new Set(["core", "reader", "node", "web", framework, "vite"])
    if (framework === "solid") packages.add("site").add("typescript")
    await mkdir(join(project, "docs/content"), { recursive: true })
    await mkdir(join(project, "docs/public"), { recursive: true })
    await writeFile(
      join(project, "package.json"),
      JSON.stringify({
        name: "installed-docs-vite-" + framework,
        type: "module",
        dependencies: {
          ...Object.fromEntries(
            [...packages].map((name) => {
              const specifier = "@docs-sdk-dev/" + name
              return [specifier, "file:" + tarballs.get(specifier)!]
            }),
          ),
          vite: "8.3.8",
          typescript: "6.0.3",
          ...(framework === "solid"
            ? {
                "@solidjs/vite-plugin": "3.0.1",
                "@solidjs/web": "2.0.5",
                "@ui-sdk/solid": "0.1.0-beta.24",
                "solid-js": "2.0.5",
              }
            : {
                react: "19.3.1",
                "react-dom": "19.3.1",
              }),
        },
      }),
    )
    installPacked(project, tarballs)
    const resolveInstalled = createRequire(join(project, "package.json"))
    assert.ok(
      resolveInstalled.resolve("@docs-sdk-dev/vite").startsWith(join(project, "node_modules")),
    )
    const featureTitle = `Installed ${framework} guide`
    const markdown = join(project, "docs/content/index.md")
    await writeFile(markdown, `# ${featureTitle}\n\nImported public content.\n`)
    await writeFile(join(project, "docs/public/contract.txt"), "public docs asset")
    const component =
      framework === "solid"
        ? "export default function Interactive() { return <button>Installed Solid island</button> }"
        : 'import React from "react"; export default function Interactive() { return <button>Installed React island</button> }'
    await writeFile(join(project, "docs/island.tsx"), component)
    await writeFile(
      join(project, "docs/content/interactive.mdx"),
      "# Interactive\n\n<Interactive />\n",
    )
    await writeFile(
      join(project, "docs/docs.config.ts"),
      `
      import { defineConfig, defineComponent } from "@docs-sdk-dev/node/config"
      export default defineConfig({
        components: [defineComponent({
          name: "Interactive",
          props: {},
          markdown: () => "Interactive fallback",
          web: "island.tsx"${framework === "react" ? ', framework: "react"' : ""},
        })],
      })
    `,
    )
    await writeFile(
      join(project, "index.html"),
      '<!doctype html><div id="app"></div><script type="module" src="/src.tsx"></script>',
    )
    const react = framework === "react"
    const renderer = react
      ? 'import React from "react"; import { createRoot } from "react-dom/client"; const root = createRoot(document.querySelector("#app"))'
      : 'import { render } from "@solidjs/web"; let dispose = () => {}'
    const mount = react
      ? "root.render(<App />)"
      : 'dispose(); dispose = render(() => <App />, document.querySelector("#app"))'
    await writeFile(
      join(project, "src.tsx"),
      `
      import initialPublication from "virtual:docs/publication"
      import { islands as initialIslands } from "virtual:docs/modules"
      import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
      import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
      import { DocsProvider } from "@docs-sdk-dev/${react ? "react/runtime" : "solid"}"
      import { DocsEmbed } from "@docs-sdk-dev/${framework}/experience"
      ${renderer}
      let publication = initialPublication
      let islands = initialIslands
      function show() {
        const runtime = createDocsRuntime({ reader: createCompiledPublication(publication) })
        function App() {
          return <DocsProvider runtime={runtime}>
            <DocsEmbed identity="guide/index" />
            <DocsEmbed identity="guide/interactive" content={{ registry: islands }} />
          </DocsProvider>
        }
        ${mount}
        runtime.search("Interactive").then((results) => {
          document.body.dataset.searchMatches = String(results.length)
        })
      }
      show()
      if (import.meta.hot) {
        import.meta.hot.accept(["virtual:docs/publication", "virtual:docs/modules"], ([next, modules]) => {
          publication = next?.default ?? publication
          islands = modules?.islands ?? islands
          show()
        })
      }
    `,
    )
    await writeFile(
      join(project, "vite.config.mjs"),
      `
      import { defineConfig } from "vite"
      import { docsPlugin } from "@docs-sdk-dev/vite"
      ${framework === "solid" ? 'import solid from "@solidjs/vite-plugin"' : ""}
      export default defineConfig({
        plugins: [${framework === "solid" ? "solid(), " : ""}docsPlugin({ root: "docs", typegen: true })],
        build: { outDir: "host-output" },
        server: { host: "127.0.0.1", port: 0 },
      })
    `,
    )
    await writeFile(
      join(project, "vite-types.ts"),
      `
      /// <reference types="@docs-sdk-dev/vite/client" />
      import manifest from "virtual:docs/manifest"
      import { islands } from "virtual:docs/modules"
      import type { DocumentId } from "./docs/.docs-sdk/vite-project.d.ts"
      const id: DocumentId = "guide/index"
      void [id, manifest.buildRevision, islands.Interactive]
    `,
    )
    const started = performance.now()
    run(
      process.execPath,
      [
        resolveInstalled.resolve("vite/package.json").replace("package.json", "bin/vite.js"),
        "build",
      ],
      project,
    )
    const buildMs = Math.round(performance.now() - started)
    run(
      process.execPath,
      [
        resolveInstalled.resolve("typescript/bin/tsc"),
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--module",
        "NodeNext",
        "vite-types.ts",
      ],
      project,
    )
    const assets = join(project, "host-output/assets")
    let javascriptGzip = 0
    for (const file of await readdir(assets))
      if (file.endsWith(".js"))
        javascriptGzip += gzipSync(await readFile(join(assets, file))).length
    assert.match(await readFile(join(project, "host-output/index.html"), "utf8"), /id="app"/)
    assert.equal(
      await readFile(join(project, "host-output/contract.txt"), "utf8"),
      "public docs asset",
    )
    assert.match(
      await readFile(join(project, "docs/.docs-sdk/vite-project.d.ts"), "utf8"),
      /"guide\/index"/,
    )
    const { createServer } = (await import(
      pathToFileURL(resolveInstalled.resolve("vite")).href
    )) as typeof import("vite")
    const vite = await createServer({
      root: project,
      configFile: join(project, "vite.config.mjs"),
      logLevel: "error",
    })
    try {
      await vite.listen(0)
      const address = vite.httpServer?.address()
      assert.ok(address && typeof address === "object")
      const origin = `http://127.0.0.1:${address.port}/`
      const browser = await chromium.launch()
      try {
        const page = await browser.newPage()
        await page.goto(origin)
        await page.getByRole("heading", { name: featureTitle }).waitFor()
        await page.getByText("Imported public content.").waitFor()
        await page.waitForFunction(() => Number(document.body.dataset.searchMatches) > 0)
        await page.getByRole("button", { name: /Installed (Solid|React) island/ }).waitFor()
        await page.evaluate(() => {
          document.body.dataset.hmrMarker = "same-page"
        })
        await writeFile(markdown, `# Edited ${featureTitle}\n`)
        await page.getByRole("heading", { name: "Edited " + featureTitle }).waitFor()
        assert.equal(await page.locator("body").getAttribute("data-hmr-marker"), "same-page")
        await page.getByRole("button", { name: /Installed (Solid|React) island/ }).waitFor()
        console.log(
          `\u2713 Packed ${framework} Vite consumer rendered the publication, search, islands, and content HMR in Chromium (${buildMs} ms build, ${javascriptGzip} gzip JavaScript bytes)`,
        )
      } finally {
        await browser.close()
      }
    } finally {
      await vite.close()
    }

    if (framework === "solid") {
      const site = join(project, "site")
      await mkdir(join(site, "content"), { recursive: true })
      await mkdir(join(site, "site"))
      await writeFile(join(site, "package.json"), '{"type":"module"}')
      await writeFile(join(site, "content/index.md"), "# Installed zero-config Site")
      await writeFile(
        join(site, "vite.config.ts"),
        'throw Error("Site searched for a Vite config")',
      )
      const build = (extra: string) =>
        JSON.parse(
          run(
            process.execPath,
            [
              "--input-type=module",
              "-e",
              `
        import { buildSite } from "@docs-sdk-dev/site/build";
        console.log(JSON.stringify(await buildSite(process.cwd(), ${extra})));
      `,
            ],
            site,
          ),
        ) as { webCache: string; serverDirectory?: string }
      assert.equal(build("{}").webCache, "miss")
      assert.match(
        await readFile(join(site, "dist/site/index.html"), "utf8"),
        /Installed zero-config Site/,
      )
      await writeFile(
        join(site, "site/theme.tsx"),
        `export default { Header: () => <header>BEFORE_TRANSFORM</header> }`,
      )
      await writeFile(
        join(site, "docs.config.ts"),
        `
        import { defineConfig } from "@docs-sdk-dev/site/config"
        export default defineConfig({ site: { vite: ({target}) => ({
          plugins: [{ name: "installed-site-plugin", transform(code, id) {
            if (id.endsWith("/site/theme.tsx")) return code.replace(
              "BEFORE_TRANSFORM", "Installed plugin " + target)
          } }],
        }) } })
      `,
      )
      const receipt = build("{ ssr: true }")
      assert.equal(receipt.webCache, "off")
      assert.match(
        await readFile(join(site, "dist/site/index.html"), "utf8"),
        /Installed plugin server/,
      )
      assert.ok(receipt.serverDirectory)
      const served = run(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
        import { serveSite } from "@docs-sdk-dev/site/server";
        const server = await serveSite(process.cwd(), { port: 0, host: "127.0.0.1" });
        try {
          const response = await fetch(server.url);
          if (!response.ok) throw new Error("HTTP " + response.status);
          console.log(await response.text());
        } finally { await server.close(); }
      `,
        ],
        site,
      )
      assert.match(served, /Installed plugin server/)
      console.log("\u2713 Packed Site built zero-config SSG and plugin-equipped SSR")
    }
  }
} finally {
  await rm(scratch, { recursive: true, force: true })
}

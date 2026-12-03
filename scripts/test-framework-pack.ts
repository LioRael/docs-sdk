import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { once } from "node:events"
import { createInterface } from "node:readline"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createProject } from "create-docs-sdk"

const root = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), "docs-framework-install-"))
const sdk = ["reader", "core", "web", "react", "next", "node", "cli"]
const mounted = "/manual"
const canonical = "https://docs.example.test" + mounted
const crawler = { "user-agent": "Twitterbot/1.0" }
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVQImWNgAAAAAgABIZgxMwAAAABJRU5ErkJggg==",
  "base64",
)
function run(executable: string, args: string[], cwd: string) {
  return execFileSync(executable, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  })
}

async function withServer(
  project: string,
  args: string[],
  check: (origin: string) => Promise<void>,
) {
  const server = spawn(process.execPath, args, {
    cwd: project,
    env: { ...process.env, PORT: "0", NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  })
  const closed = once(server, "close")
  const timer = setTimeout(() => server.kill(), 45_000)
  try {
    for await (const line of createInterface({ input: server.stdout })) {
      const origin = line.match(/http:\/\/localhost:\d+/)?.[0]
      if (origin) return await check(origin)
    }
    assert.fail("The packed framework server did not report a listening URL.")
  } finally {
    clearTimeout(timer)
    server.kill()
    await closed
  }
}

async function verifyMetadata(origin: string) {
  const page = await fetch(origin + mounted + "/guide/author/", {
    headers: crawler,
    redirect: "manual",
  })
  assert.equal(page.status, 200)
  const html = await page.text()
  const head = html.split("</head>")[0]!
  assert.equal(head.match(/<title>/g)?.length, 1)
  assert.match(head, /<title>Independent native authoring · Packed guide<\/title>/)
  assert.ok(head.includes(`rel="canonical" href="${canonical}/guide/author/"`))
  assert.match(head, /name="description" content="A packed web host\."/)
  assert.match(head, /name="robots" content="noindex"/)
  assert.match(head, /property="og:title" content="Independent native authoring"/)
  assert.match(head, /name="twitter:card" content="summary_large_image"/)
  assert.match(html, /type="application\/ld\+json"/)
  const imageUrl = head.match(/property="og:image" content="([^"]+)"/)?.[1]
  assert.ok(imageUrl?.startsWith(canonical + "/resource-assets/metadata/"))
  const imagePath = new URL(imageUrl!).pathname
  const image = await fetch(origin + imagePath)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get("content-type"), "image/png")
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png)
  assert.equal((await fetch(origin + imagePath, { method: "HEAD" })).status, 200)
  assert.equal((await fetch(origin + imagePath.replace(/[^/]+$/, "unknown.png"))).status, 404)
  const sitemap = await fetch(origin + mounted + "/sitemap.xml")
  assert.equal(sitemap.status, 200)
  assert.match(sitemap.headers.get("content-type") ?? "", /^application\/xml/)
  const xml = await sitemap.text()
  assert.ok(xml.includes(`<loc>${canonical}/guide/introduction/</loc>`))
  assert.ok(!xml.includes(`${canonical}/guide/author/`))
  const robots = await fetch(origin + mounted + "/robots.txt")
  assert.equal(robots.status, 200)
  assert.ok((await robots.text()).includes(`Sitemap: ${canonical}/sitemap.xml`))
  assert.equal((await fetch(origin + mounted + "/guide/no-such-document/")).status, 404)
  return html
}

async function verifyGeneratedImage(origin: string, project: string) {
  const page = await fetch(origin + mounted + "/guide/package-counter/", { headers: crawler })
  assert.equal(page.status, 200)
  const head = (await page.text()).split("</head>")[0]!
  const url = head.match(/property="og:image" content="([^"]+)"/)?.[1]
  assert.ok(url?.startsWith(canonical + "/resource-assets/metadata/og/"))
  const path = new URL(url!).pathname
  const publication = JSON.parse(
    await readFile(join(project, ".docs-sdk/web-publication.json"), "utf8"),
  )
  const relative = path.slice(mounted.length + 1)
  assert.ok(publication.og.entries.some((entry: { path: string }) => entry.path === relative))
  assert.ok(!Object.hasOwn(publication.resources, relative))
  const images = await Promise.all([
    fetch(origin + path, { redirect: "manual" }),
    fetch(origin + path, { redirect: "manual" }),
  ])
  const results = await Promise.all(
    images.map(async (image) => {
      assert.equal(image.status, 200)
      assert.equal(image.headers.get("content-type"), "image/png")
      return Buffer.from(await image.arrayBuffer())
    }),
  )
  assert.deepEqual(results[0], results[1])
  assert.equal(results[0]!.toString("ascii", 12, 16), "IHDR")
  assert.equal(results[0]!.readUInt32BE(16), 1200)
  assert.equal(results[0]!.readUInt32BE(20), 630)
  const etag = images[0]!.headers.get("etag")
  assert.ok(etag)
  assert.equal(
    (await fetch(origin + path, { method: "HEAD", headers: { "if-none-match": etag } })).status,
    304,
  )
}

try {
  const packed = Object.values<{ name: string; filename: string }>(
    JSON.parse(
      run(
        "npm",
        [
          "pack",
          "--json",
          "--pack-destination",
          scratch,
          ...sdk.flatMap((name) => ["--workspace", "@docs-sdk-dev/" + name]),
          "--workspace",
          "create-docs-sdk",
        ],
        root,
      ),
    ),
  )
  const tarballs = new Map(
    packed.map((pkg) => [pkg.name.split("/").at(-1)!, join(scratch, pkg.filename)]),
  )
  const [fixtureExtension] = Object.values<{ filename: string }>(
    JSON.parse(
      run(
        "npm",
        ["pack", "--json", "--pack-destination", scratch],
        join(root, "tests/fixtures/content-dx-package"),
      ),
    ),
  )
  const extension = join(scratch, "island-extension")
  await mkdir(extension)
  await writeFile(
    join(extension, "package.json"),
    JSON.stringify({
      name: "docs-island-fixture",
      version: "1.0.0",
      type: "module",
      exports: "./index.js",
    }),
  )
  await writeFile(
    join(extension, "index.js"),
    `
    import { defineComponent } from "@docs-sdk-dev/core"
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    import { createIslandLoader, defineIslandAdapter } from "@docs-sdk-dev/web/island-adapter"
    export const extension = defineExtension({ id: "fixture/island", version: "1", components: [defineComponent({
      name: "ExternalPreview", web: "site/preview.js", activation: "manual", preload: "intent", markdown: () => "Portable preview.",
    })] })
    const adapter = defineIslandAdapter({ id: extension.id, mount() { return { dispose() {} } } })
    export const install = (load, resources) => createIslandLoader(adapter, load, { resources })
  `,
  )
  const [packedExtension] = Object.values<{ filename: string }>(
    JSON.parse(run("npm", ["pack", "--json", "--pack-destination", scratch], extension)),
  )
  for (const framework of ["react", "next"] as const) {
    const project = join(scratch, framework)
    await mkdir(project)
    await writeFile(
      join(project, "package.json"),
      JSON.stringify({ private: true, type: "module" }),
    )
    const packages =
      framework === "react"
        ? ["react", "web", "core", "reader"]
        : sdk.filter((name) => name !== "cli")
    await writeFile(
      join(project, "index.ts"),
      framework === "react"
        ? 'import { DocsPage, defineTheme } from "@docs-sdk-dev/react/server"; export { DocsPage, defineTheme };'
        : 'import { createDocs } from "@docs-sdk-dev/next/server"; import { buildPublication } from "@docs-sdk-dev/next/build"; export { createDocs, buildPublication };',
    )
    run(
      "npm",
      [
        "install",
        "--prefer-offline",
        "--no-audit",
        "--no-fund",
        ...packages.map((name) => tarballs.get(name)!),
        join(scratch, packedExtension!.filename),
        "react@19.3.1",
        "react-dom@19.3.1",
        "@types/react@19.3.3",
        "@types/react-dom@19.3.0",
        ...(framework === "next" ? ["next@16.4.6"] : []),
      ],
      project,
    )
    run(
      process.execPath,
      [
        resolve("node_modules/typescript/bin/tsc"),
        "--ignoreConfig",
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--module",
        "NodeNext",
        "--target",
        "ES2023",
        "index.ts",
      ],
      project,
    )
    const forbidden = [
      "solid-js",
      "@docs-sdk-dev/solid",
      "@docs-sdk-dev/site",
      "@docs-sdk-dev/cli",
      "@takumi-rs/core",
      "vite",
    ]
    if (framework === "react") forbidden.push("next", "@docs-sdk-dev/node", "@docs-sdk-dev/next")
    run(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import assert from "node:assert/strict"
      for (const name of ${JSON.stringify(forbidden)}) assert.throws(() => import.meta.resolve(name), { code: "ERR_MODULE_NOT_FOUND" })
      const { createElement } = await import("react")
      const { renderToStaticMarkup } = await import("react-dom/server")
      const { CopyCode } = await import("@docs-sdk-dev/react/copy")
      assert.match(renderToStaticMarkup(createElement(CopyCode, { text: "npm install example" })), /Copy code/)
      const { CodeBlock, createCodeBlockBehavior, Search, ThemeSwitcher } = await import("@docs-sdk-dev/react/client")
      const code = createCodeBlockBehavior(() => ({ value: "bun install" }))
      const markup = renderToStaticMarkup(createElement(CodeBlock.Root, { behavior: code }, createElement(CodeBlock.Content)))
      assert.ok(markup.includes("<code>bun install</code>"))
      assert.match(renderToStaticMarkup(createElement(ThemeSwitcher)), /aria-label="System"/)
      assert.equal(typeof Search.Item, "function")
      assert.match((await import("@docs-sdk-dev/react/theme")).appearanceScript, /docs-sdk:appearance/)
      const { DocsPage, IslandResourceHints } = await import("@docs-sdk-dev/react/server")
      assert.equal(typeof DocsPage, "function")
      const hint = { revision: "packed", files: [{ href: "/packed-preview.js", kind: "module", bytes: 42 }] }
      const { createRegistry } = await import("@docs-sdk-dev/core/extensions")
      const { extension, install } = await import("docs-island-fixture")
      const [component] = createRegistry({ extensions: [extension] }).components
      assert.equal(component.preload, "intent")
      assert.equal(component.activation, "manual")
      let evaluations = 0
      const loader = install(async () => { evaluations++; return {} }, hint)
      assert.equal(loader.resources, hint)
      assert.equal(evaluations, 0)
      assert.equal(typeof await loader(), "function")
      assert.equal(evaluations, 1)
      const hints = renderToStaticMarkup(createElement("html", null, createElement("head"), createElement("body", null,
        createElement(IslandResourceHints, { candidates: [hint, hint] }))))
      assert.equal(hints.match(/rel="modulepreload" href="[/]packed-preview[.]js"/g)?.length, 1)
      const { renderIslandPreview } = await import("@docs-sdk-dev/web/island-preview")
      const preview = renderIslandPreview({ adapter: "example", revision: "packed", render: () => "<button>Example</button>" })
      assert.equal(preview.html, "<button>Example</button>")
      ${framework === "next" ? 'assert.equal(typeof (await import("@docs-sdk-dev/next/build")).buildPublication, "function")' : ""}
    `,
      ],
      project,
    )
    assert.ok(tarballs.has(framework))
    console.log("Verified independent " + framework + " tarball installation and types.")
  }
  for (const framework of ["react", "next"] as const) {
    const project = join(scratch, "starter-" + framework)
    await createProject(project, { framework })
    await assert.rejects(readFile(join(project, "docs.config.ts")), { code: "ENOENT" })
    await writeFile(
      join(project, "docs.config.ts"),
      `
        import { defineConfig } from "@docs-sdk-dev/cli/config"
        export default defineConfig({ site: { url: ${JSON.stringify(canonical)} }, redirects: [{ from: "/old-guide/", to: "/guide/introduction/" }] })
      `,
    )
    await writeFile(
      join(project, "content/metadata.ts"),
      `
      import { defineMetadata } from "@docs-sdk-dev/core"
      export default defineMetadata({ title: { template: "%s · Packed guide" }, indexing: { exclude: [{ document: "author" }] } })
    `,
    )
    await writeFile(join(project, "content/og.png"), png)
    const extensions = join(project, "content/extensions")
    await mkdir(extensions, { recursive: true })
    await writeFile(
      join(extensions, "notes.extension.ts"),
      'import { notes } from "@docs-dx/notes"\nexport default notes({ title: "Release notes" })\n',
    )
    const guide = join(project, "content/pages/guide")
    await writeFile(
      join(guide, "package-counter.mdx"),
      `---
openGraph:
  image:
    generate: documentation
    mode: dynamic
---

# Package counter

<ReleaseCounter />
`,
    )
    await writeFile(
      join(guide, "author.tsx"),
      `
      import type { NativePageProps } from "@docs-sdk-dev/react"
      import { content } from "@docs-sdk-dev/core/content"
      export const meta = { title: "Independent native authoring", description: "A packed web host." }
      export const body = content.group([content.heading("Portable body"), content.paragraph("Published without a JSX reader.")])
      export default function Page({ children, document }: NativePageProps) {
        return <section data-packed-native={document.identity.id}>{children}</section>
      }
    `,
    )
    if (framework === "react")
      await writeFile(
        join(guide, "author-interactive.tsx"),
        `
      import { useState } from "react"
      export const interactive = true
      export const projection = { markdown: "A portable description of the counter." }
      export default function Counter() {
        const [count, setCount] = useState(0)
        return <button type="button" onClick={() => setCount(count + 1)}>Packed counter {count}</button>
      }
    `,
      )
    if (framework === "next") {
      await writeFile(
        join(guide, "ssr.md"),
        "---\ntwitter: null\n---\n\n# Request-time page\n\nDelivered at request time.\n",
      )
      const app = join(project, "app")
      const route = join(app, "guide/ssr")
      await mkdir(route, { recursive: true })
      await writeFile(
        join(route, "page.js"),
        `
        import { docs, renderDocsPage } from "../../../lib/docs-page.js"
        const slug = ["guide", "ssr"]
        export const dynamic = "force-dynamic"
        export function generateMetadata() { return docs.getMetadata(slug) }
        export default async function Page() { return renderDocsPage(await docs.getPage(slug)) }
      `,
      )
      const catchAll = join(app, "[...slug]/page.js")
      const source = await readFile(catchAll, "utf8")
      await writeFile(
        catchAll,
        "export const revalidate = 1\n" +
          source.replace(
            "return docs.generateStaticParams({ excludeNative: true })",
            "return docs.generateStaticParams({ excludeNative: true }).then(paths => paths.filter(({ slug }) => slug.join('/') !== 'guide/ssr'))",
          ),
      )
    }
    const dependencies = [
      ...sdk.filter((name) => framework === "next" || name !== "next"),
      "create-docs-sdk",
    ]
    run(
      "npm",
      [
        "install",
        "--prefer-offline",
        "--no-audit",
        "--no-fund",
        ...dependencies.map((name) => tarballs.get(name)!),
        join(scratch, fixtureExtension!.filename),
      ],
      project,
    )
    run(
      "npm",
      [
        "install",
        "--prefer-offline",
        "--no-audit",
        "--no-fund",
        "--include=optional",
        "@takumi-rs/core@2.22.1",
      ],
      project,
    )
    run(process.execPath, ["-e", 'new (require("@takumi-rs/core").Renderer)()'], project)
    run("npm", ["run", "typecheck"], project)
    const build = run(
      "npm",
      ["run", "build", ...(framework === "next" ? ["--", "--webpack"] : [])],
      project,
    )
    assert.ok(build.includes('"documents": 6'))
    if (framework === "next") {
      assert.match(build, /● \/guide\/introduction/)
      assert.match(
        await readFile(join(project, ".next/server/app/guide/release-notes.html"), "utf8"),
        /Includes the extension.s published release summary/,
      )
      const packaged = await readFile(
        join(project, ".next/server/app/guide/package-counter.html"),
        "utf8",
      )
      assert.match(packaged, /Portable release counter/)
      assert.match(packaged, /data-docs-island/)
      const native = await readFile(join(project, ".next/server/app/guide/author.html"), "utf8")
      assert.match(native, /data-packed-native="author"/)
      assert.match(native, /id="portable-body"/)
      assert.match(native, /Published without a JSX reader/)
      assert.match(native, /<title>Independent native authoring · Packed guide<\/title>/)
      assert.match(build, /ƒ \/api\/search/)
      const home = await readFile(join(project, ".next/server/app/index.html"), "utf8")
      assert.match(home, /<title>Introduction · Packed guide<\/title>/)
      assert.match(home, /<h1>Introduction<\/h1>/)
      const { redirects } = JSON.parse(
        await readFile(join(project, ".next/routes-manifest.json"), "utf8"),
      )
      const redirect = redirects.find(
        (entry: { source: string }) => entry.source === mounted + "/old-guide",
      )
      assert.equal(redirect?.statusCode, 308)
      assert.equal(redirect?.destination, mounted + "/guide/introduction/")
      await withServer(
        project,
        ["node_modules/next/dist/bin/next", "start", "--port", "0"],
        async (origin) => {
          await verifyMetadata(origin)
          await verifyGeneratedImage(origin, project)
          const ssr = await fetch(origin + mounted + "/guide/ssr/", {
            headers: crawler,
            redirect: "manual",
          })
          assert.equal(ssr.status, 200)
          assert.match(ssr.headers.get("cache-control") ?? "", /no-store/)
          const head = (await ssr.text()).split("</head>")[0]!
          assert.match(head, /<title>Request-time page · Packed guide<\/title>/)
          assert.doesNotMatch(head, /noindex/)
          assert.match(head, /property="og:title" content="Request-time page"/)
          assert.doesNotMatch(head, /name="twitter:/)
          const isr = await fetch(origin + mounted + "/guide/introduction/", { headers: crawler })
          assert.equal(isr.status, 200)
          assert.match(isr.headers.get("cache-control") ?? "", /s-maxage=1(?:,|$)/)
          assert.match(
            (await isr.text()).split("</head>")[0]!,
            /<title>Introduction · Packed guide<\/title>/,
          )
        },
      )
    } else {
      await withServer(project, ["server.mjs"], async (origin) => {
        await verifyGeneratedImage(origin, project)
        const generated = await fetch(origin + mounted + "/guide/release-notes/")
        assert.equal(generated.status, 200)
        assert.match(await generated.text(), /Includes the extension.s published release summary/)
        const packaged = await fetch(origin + mounted + "/guide/package-counter/")
        assert.equal(packaged.status, 200)
        assert.match(await packaged.text(), /data-docs-island/)
        const native = await verifyMetadata(origin)
        assert.match(native, /data-packed-native="author"/)
        assert.match(native, /id="portable-body"/)
        assert.match(native, /Published without a JSX reader/)
        assert.doesNotMatch(native, /docs-page-data|\/_docs\/client\.js/)
        const interactive = await (
          await fetch(origin + mounted + "/guide/author-interactive/")
        ).text()
        assert.match(interactive, /Packed counter /)
        const routeChunk = interactive.match(
          /"nativeChunk":"(\/manual\/_docs\/native\/view-\d+\.js)"/,
        )?.[1]
        assert.ok(routeChunk)
        assert.doesNotMatch(interactive, /content\/pages\/guide\/author-interactive\.tsx/)
        assert.equal((await fetch(origin + routeChunk)).status, 200)
        assert.equal((await fetch(origin + routeChunk.replace(/\.js$/, ".mjs"))).status, 404)
      })
    }
    console.log(
      "Built the independently installed " +
        framework +
        " starter with native authoring and an installed extension.",
    )
  }
} finally {
  await rm(scratch, { recursive: true, force: true })
}

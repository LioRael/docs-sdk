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
function run(executable: string, args: string[], cwd: string) {
  return execFileSync(executable, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  })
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
      const { DocsPage } = await import("@docs-sdk-dev/react/server")
      assert.equal(typeof DocsPage, "function")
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
    if (framework === "next") {
      await writeFile(
        join(project, "docs.config.ts"),
        `
        import { defineConfig } from "@docs-sdk-dev/cli/config"
        export default defineConfig({ redirects: [{ from: "/old-guide/", to: "/guide/introduction/" }] })
      `,
      )
    }
    const extensions = join(project, "content/extensions")
    await mkdir(extensions, { recursive: true })
    await writeFile(
      join(extensions, "notes.extension.ts"),
      'import { notes } from "@docs-dx/notes"\nexport default notes({ title: "Release notes" })\n',
    )
    const guide = join(project, "content/pages/guide")
    await writeFile(join(guide, "package-counter.mdx"), "# Package counter\n\n<ReleaseCounter />\n")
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
    run("npm", ["run", "typecheck"], project)
    const build = run(
      "npm",
      ["run", "build", ...(framework === "next" ? ["--", "--webpack"] : [])],
      project,
    )
    assert.ok(build.includes(`"documents": ${framework === "react" ? 6 : 5}`))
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
      assert.match(native, /<title>Independent native authoring<\/title>/)
      assert.match(build, /ƒ \/api\/search/)
      const home = await readFile(join(project, ".next/server/app/index.html"), "utf8")
      assert.match(home, /<title>Introduction<\/title>/)
      assert.match(home, /<h1>Introduction<\/h1>/)
      const { redirects } = JSON.parse(
        await readFile(join(project, ".next/routes-manifest.json"), "utf8"),
      )
      const redirect = redirects.find((entry: { source: string }) => entry.source === "/old-guide")
      assert.equal(redirect?.statusCode, 308)
      assert.equal(redirect?.destination, "/guide/introduction/")
    } else {
      const server = spawn(process.execPath, ["server.mjs"], {
        cwd: project,
        env: { ...process.env, PORT: "0" },
        stdio: ["ignore", "pipe", "inherit"],
      })
      const closed = once(server, "close")
      const timer = setTimeout(() => server.kill(), 30_000)
      try {
        let checked = false
        for await (const line of createInterface({ input: server.stdout })) {
          const origin = line.match(/http:\/\/localhost:\d+/)?.[0]
          if (!origin) continue
          const generated = await fetch(origin + "/guide/release-notes/")
          assert.equal(generated.status, 200)
          assert.match(await generated.text(), /Includes the extension.s published release summary/)
          const packaged = await fetch(origin + "/guide/package-counter/")
          assert.equal(packaged.status, 200)
          assert.match(await packaged.text(), /data-docs-island/)
          const page = await fetch(origin + "/guide/author/")
          assert.equal(page.status, 200)
          const native = await page.text()
          assert.match(native, /data-packed-native="author"/)
          assert.match(native, /id="portable-body"/)
          assert.match(native, /Published without a JSX reader/)
          assert.doesNotMatch(native, /docs-page-data|\/_docs\/client\.js/)
          const interactive = await (await fetch(origin + "/guide/author-interactive/")).text()
          assert.match(interactive, /Packed counter /)
          const routeChunk = interactive.match(
            /"nativeChunk":"(\/_docs\/native\/view-\d+\.js)"/,
          )?.[1]
          assert.ok(routeChunk)
          assert.doesNotMatch(interactive, /content\/pages\/guide\/author-interactive\.tsx/)
          assert.equal((await fetch(origin + routeChunk)).status, 200)
          assert.equal((await fetch(origin + routeChunk.replace(/\.js$/, ".mjs"))).status, 404)
          checked = true
          break
        }
        assert.ok(checked, "The independent React host served the native view")
      } finally {
        clearTimeout(timer)
        server.kill()
        await closed
      }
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

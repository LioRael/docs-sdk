import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createProject } from "create-docs-sdk"

const root = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), "docs-framework-install-"))
const sdk = ["reader", "core", "web", "react", "next", "node", "cli"]
function run(executable: string, args: string[], cwd: string) {
  return execFileSync(executable, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } })
}

try {
  const packed = Object.values<{ name: string; filename: string }>(JSON.parse(run("npm", ["pack", "--json", "--pack-destination", scratch,
    ...sdk.flatMap(name => ["--workspace", "@docs-sdk-dev/" + name]), "--workspace", "create-docs-sdk"], root)))
  const tarballs = new Map(packed.map(pkg => [pkg.name.split("/").at(-1)!, join(scratch, pkg.filename)]))
  for (const framework of ["react", "next"] as const) {
    const project = join(scratch, framework)
    await mkdir(project)
    await writeFile(join(project, "package.json"), JSON.stringify({ private: true, type: "module" }))
    const packages = framework === "react" ? ["react", "web", "core", "reader"] : sdk.filter(name => name !== "cli")
    await writeFile(join(project, "index.ts"), framework === "react"
      ? 'import { DocsPage, defineTheme } from "@docs-sdk-dev/react/server"; export { DocsPage, defineTheme };'
      : 'import { createDocs } from "@docs-sdk-dev/next/server"; import { buildPublication } from "@docs-sdk-dev/next/build"; export { createDocs, buildPublication };')
    run("npm", ["install", "--prefer-offline", "--no-audit", "--no-fund", ...packages.map(name => tarballs.get(name)!),
      "react@19.3.1", "react-dom@19.3.1", "@types/react@19.3.3", "@types/react-dom@19.3.0",
      ...(framework === "next" ? ["next@16.4.6"] : [])], project)
    run(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "--ignoreConfig", "--noEmit", "--strict", "--skipLibCheck",
      "--module", "NodeNext", "--target", "ES2023", "index.ts"], project)
    const forbidden = ["solid-js", "@docs-sdk-dev/solid", "@docs-sdk-dev/site", "@docs-sdk-dev/cli", "vite"]
    if (framework === "react") forbidden.push("next", "@docs-sdk-dev/node", "@docs-sdk-dev/next")
    run(process.execPath, ["--input-type=module", "-e", `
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
    `], project)
    assert.ok(tarballs.has(framework))
    console.log("Verified independent " + framework + " tarball installation and types.")
  }
  for (const framework of ["react", "next"] as const) {
    const project = join(scratch, "starter-" + framework)
    await createProject(project, { framework })
    if (framework === "next") {
      const config = join(project, "docs.config.ts")
      const source = await readFile(config, "utf8")
      await writeFile(config, source.replace("defineConfig({", 'defineConfig({ redirects: [{ from: "/old-guide/", to: "/guide/introduction/" }],'))
    }
    const dependencies = [...sdk.filter(name => framework === "next" || name !== "next"), "create-docs-sdk"]
    run("npm", ["install", "--prefer-offline", "--no-audit", "--no-fund", ...dependencies.map(name => tarballs.get(name)!)], project)
    const build = run("npm", ["run", "build", ...(framework === "next" ? ["--", "--webpack"] : [])], project)
    assert.match(build, /"documents": 2/)
    if (framework === "next") {
      assert.match(build, /● \/guide\/introduction/)
      assert.match(build, /ƒ \/api\/search/)
      const home = await readFile(join(project, ".next/server/app/index.html"), "utf8")
      assert.match(home, /<title>Introduction<\/title>/)
      assert.match(home, /<h1>Introduction<\/h1>/)
      const { redirects } = JSON.parse(await readFile(join(project, ".next/routes-manifest.json"), "utf8"))
      const redirect = redirects.find((entry: { source: string }) => entry.source === "/old-guide")
      assert.equal(redirect?.statusCode, 308)
      assert.equal(redirect?.destination, "/guide/introduction/")
    }
    console.log("Built the independently installed " + framework + " starter.")
  }
} finally {
  await rm(scratch, { recursive: true, force: true })
}

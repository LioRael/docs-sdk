import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const root = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), "docs-framework-install-"))
const sdk = ["reader", "core", "web", "react", "next", "node"]
function run(executable: string, args: string[], cwd: string) {
  return execFileSync(executable, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] })
}

try {
  const packed = Object.values<{ name: string; filename: string }>(JSON.parse(run("npm", ["pack", "--json", "--pack-destination", scratch,
    ...sdk.flatMap(name => ["--workspace", "@docs-sdk-dev/" + name])], root)))
  const tarballs = new Map(packed.map(pkg => [pkg.name.split("/")[1]!, join(scratch, pkg.filename)]))
  for (const framework of ["react", "next"] as const) {
    const project = join(scratch, framework)
    await mkdir(project)
    await writeFile(join(project, "package.json"), JSON.stringify({ private: true, type: "module" }))
    const packages = framework === "react" ? ["react", "web", "core", "reader"] : sdk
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
      const { DocsPage } = await import("@docs-sdk-dev/react/server")
      assert.equal(typeof DocsPage, "function")
      ${framework === "next" ? 'assert.equal(typeof (await import("@docs-sdk-dev/next/build")).buildPublication, "function")' : ""}
    `], project)
    assert.ok(tarballs.has(framework))
    console.log("Verified independent " + framework + " tarball installation and types.")
  }
} finally {
  await rm(scratch, { recursive: true, force: true })
}

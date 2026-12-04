import "./workspace-check.mjs"
import { spawnSync } from "node:child_process"
import { readFile, readdir, stat, writeFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

const compiler = fileURLToPath(import.meta.resolve("typescript/bin/tsc"))
const args = process.argv.slice(2)
const build = spawnSync(process.execPath, [compiler, "-b", "tsconfig.packages.json", ...args], {
  stdio: "inherit",
})
if (build.error) throw build.error
if (build.status !== 0) process.exit(build.status ?? 1)

const source = new URL("../packages/solid/src/", import.meta.url)
const dist = new URL("../packages/solid/dist/", import.meta.url)
const inputs = (await readdir(source)).filter((file) => file.endsWith(".tsx"))
const inputsToCompiler = [new URL(import.meta.url), new URL("../bun.lock", import.meta.url)]
const stamp = Math.max(
  ...(await Promise.all(inputsToCompiler.map((path) => stat(path)))).map((file) => file.mtimeMs),
)

for (const filename of inputs) {
  const name = filename.slice(0, -4)
  const jsx = new URL(name + ".jsx", dist)
  const server = new URL(name + ".js", dist)
  const browser = new URL(name + ".browser.js", dist)
  if (args.includes("--clean")) {
    const { rm } = await import("node:fs/promises")
    await Promise.all([server, browser].map((file) => rm(file, { force: true })))
    continue
  }
  const updated = Math.max((await stat(jsx)).mtimeMs, stamp)
  const output = await Promise.all(
    [server, browser].map((file) =>
      stat(file).catch((error) => {
        if (error.code !== "ENOENT") throw error
        return undefined
      }),
    ),
  )
  if (output.every((file) => file && file.mtimeMs >= updated)) continue
  // TypeScript emits JSX with types erased and writes the shared declarations. Solid owns
  // both runtime projections. Their entry points are selected by the package's browser condition.
  const { transform } = await import("@solidjs/compiler")
  const value = await readFile(jsx, "utf8")
  const options = { filename, hydratable: true }
  await Promise.all([
    writeFile(server, transform(value, { ...options, generate: "ssr" }).code),
    writeFile(browser, transform(value, { ...options, generate: "dom" }).code),
  ])
}

import "./workspace-check.mjs"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { basename, dirname, join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const packages = join(root, "packages")
const compiler = fileURLToPath(
  new URL("bin/tsc", import.meta.resolve("typescript-native/package.json")),
)
const args = process.argv.slice(2)

async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true }).catch((error) => {
    if (error.code !== "ENOENT") throw error
    return []
  })
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
}

const projects = await Promise.all(
  (await readdir(packages)).map(async (name) => {
    const src = join(packages, name, "src")
    const sources = (await files(src)).filter((file) => /(?<!\.d)\.tsx?$/.test(file))
    return { name, src, dist: join(packages, name, "dist"), sources }
  }),
)

for (const { name, dist, sources } of projects) {
  const expected = new Set(
    sources.flatMap((file) => {
      const stem = file.replace(/\.tsx?$/, "")
      return [
        stem + ".d.ts",
        stem + ".js",
        stem + ".js.map",
        ...(name === "solid" && file.endsWith(".tsx")
          ? [stem + ".browser.js", stem + ".browser.js.map"]
          : []),
      ]
    }),
  )
  const outputs = new Set(await files(dist))
  if (name === "solid") outputs.delete(".solid-build")
  const stale = [...outputs].some((file) => file !== ".tsbuildinfo" && !expected.has(file))
  if (args.includes("--clean") || stale) {
    await rm(dist, { recursive: true, force: true })
  } else if (
    [...expected].some((file) => !outputs.has(file) && (name !== "solid" || file.endsWith(".d.ts")))
  ) {
    // TypeScript can skip a project whose build info survives deletion of an output.
    await rm(join(dist, ".tsbuildinfo"), { force: true })
  }
}

if (!args.includes("--clean")) {
  try {
    execFileSync(process.execPath, [compiler, "-b", "tsconfig.packages.json", ...args], {
      cwd: root,
      stdio: "inherit",
    })
  } catch (error) {
    if (error.status != null) process.exit(error.status)
    throw error
  }

  const solid = projects.find(({ name }) => name === "solid")
  if (!solid) throw new Error("Missing Solid project")
  await buildSolid(solid)
}

/** @param {{ src: string, dist: string, sources: string[] }} project */
async function buildSolid({ src, dist, sources }) {
  const inputs = await Promise.all(
    sources.sort().map(async (source) => [source, await readFile(join(src, source), "utf8")]),
  )
  const stamp = join(dist, ".solid-build")
  const hash = createHash("sha256")
  // Solid only reads these sources. The lock and script include its compiler and transform settings.
  for (const file of [import.meta.url, new URL("../bun.lock", import.meta.url)]) {
    hash.update(await readFile(new URL(file)))
  }
  const fingerprint = hash.update(JSON.stringify(inputs)).digest("hex")
  const outputs = new Set(await files(dist))
  if (
    !args.includes("--force") &&
    (await readIfPresent(stamp)) === fingerprint &&
    sources.every((source) => {
      const stem = source.replace(/\.tsx?$/, "")
      const variants = source.endsWith(".tsx") ? [stem, stem + ".browser"] : [stem]
      return variants.every((name) => outputs.has(name + ".js") && outputs.has(name + ".js.map"))
    })
  )
    return

  const [{ transform }, { default: ts }, { default: remap }] = await Promise.all([
    import("@solidjs/compiler"),
    import("typescript"),
    import("@jridgewell/remapping"),
  ])
  const compilerOptions = {
    target: ts.ScriptTarget.ES2023,
    module: ts.ModuleKind.ESNext,
    sourceMap: true,
  }

  await Promise.all(
    inputs.map(async ([source, contents]) => {
      const filename = basename(source)
      const stem = source.replace(/\.tsx?$/, "")
      /** @type {Array<[import("@solidjs/compiler").TransformOptions["generate"], string]>} */
      const variants = source.endsWith(".tsx")
        ? [
            ["ssr", ""],
            ["dom", ".browser"],
          ]
        : [[undefined, ""]]
      await Promise.all(
        variants.map(async ([generate, suffix]) => {
          const output =
            generate &&
            transform(contents, { filename, generate, hydratable: true, sourceMap: true })
          const emitted = ts.transpileModule(output ? output.code : contents, {
            fileName: filename,
            compilerOptions,
          })
          const js = join(dist, stem + suffix + ".js")
          const outputName = basename(js)
          const jsMap = parseMap(emitted.sourceMapText)
          const map = output ? remap([jsMap, parseMap(output.map)], () => null) : jsMap
          map.file = outputName
          map.sources = [relative(dirname(js), join(src, source)).replaceAll("\\", "/")]
          map.sourcesContent = [contents]
          const code = emitted.outputText.replace(
            /\/\/# sourceMappingURL=.*$/,
            `//# sourceMappingURL=${outputName}.map`,
          )
          await mkdir(dirname(js), { recursive: true })
          await Promise.all([
            writeChanged(js, code),
            writeChanged(js + ".map", JSON.stringify(map)),
          ])
        }),
      )
    }),
  )
  await writeChanged(stamp, fingerprint)
}

function parseMap(data) {
  if (!data) throw new Error("Package transform did not produce a source map")
  return /** @type {import("@jridgewell/remapping").RawSourceMap} */ (JSON.parse(data))
}

function readIfPresent(path) {
  return readFile(path, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error
  })
}

async function writeChanged(path, data) {
  if ((await readIfPresent(path)) !== data) await writeFile(path, data)
}

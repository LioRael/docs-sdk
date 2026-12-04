import { transform } from "@solidjs/compiler"
import { execFile } from "node:child_process"
import { existsSync, readdirSync } from "node:fs"
import { rm } from "node:fs/promises"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import { defineConfig } from "tsdown"

const packages = new URL("./packages/", import.meta.url)

const run = promisify(execFile)
/** @type {Set<string>} */
const invalidatedBuilds = new Set()
/** @type {Set<string>} */
const pendingPackages = new Set()
let pending = false
/** @type {Promise<void> | undefined} */
let emitting

export default defineConfig(({ watch }) =>
  readdirSync(packages, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap(({ name }) => {
      const cwd = fileURLToPath(new URL(name + "/", packages))
      const shared = {
        cwd,
        entry: ["src/**/*.ts", "src/**/*.tsx", "!src/**/*.d.ts"],
        platform: "node",
        format: "esm",
        target: "es2023",
        fixedExtension: false,
        unbundle: true,
        minify: false,
        sourcemap: true,
        dts: false,
        clean: ["dist/**/*.js", "dist/**/*.js.map"],
        report: false,
        plugins: watch ? [declarationWatch(cwd)] : [],
      }
      if (name !== "solid") return [shared]
      const deps = { neverBundle: [/^@docs-sdk-dev\/solid(?:\/|$)/] }
      return [
        { ...shared, deps, plugins: [...shared.plugins, solid("ssr")] },
        {
          ...shared,
          entry: ["src/**/*.tsx"],
          platform: "browser",
          deps,
          clean: ["dist/**/*.browser.js", "dist/**/*.browser.js.map"],
          outExtensions: () => ({ js: ".browser.js" }),
          plugins: [solid("dom")],
        },
      ]
    }),
)

/** @param {"ssr" | "dom"} generate @returns {import("tsdown").TsdownPlugin} */
function solid(generate) {
  return {
    name: "docs-sdk-solid",
    resolveId(id, importer) {
      // Browser variants use the same shared TS modules and contexts as the package's other entries.
      if (generate === "dom" && importer && /^\.\.?\//.test(id)) return { id, external: true }
    },
    transform(code, id) {
      if (!id.endsWith(".tsx")) return
      const result = transform(code, { filename: id, generate, hydratable: true, sourceMap: true })
      return { code: result.code, map: result.map ?? undefined, moduleType: "ts" }
    },
  }
}

/** @param {string} cwd @returns {import("tsdown").TsdownPlugin} */
function declarationWatch(cwd) {
  const src = join(cwd, "src")
  const dist = join(cwd, "dist")
  let changed = false
  return {
    name: "docs-sdk-declarations",
    buildStart() {
      this.addWatchFile(src)
    },
    watchChange(id) {
      const local = relative(src, id)
      if (!local.startsWith("..") && /\.tsx?$/.test(local)) changed = true
    },
    writeBundle() {
      if (changed) invalidatedBuilds.add(join(dist, ".tsbuildinfo"))
      changed = false
      pendingPackages.add(cwd)
      // Keep JavaScript feedback independent of the project graph, with one writer for declarations.
      pending = true
      emitting ??= drainDeclarations().finally(() => {
        emitting = undefined
      })
    },
  }
}

async function drainDeclarations() {
  while (pending) {
    pending = false
    try {
      const dirty = [...invalidatedBuilds]
      const packages = [...pendingPackages]
      invalidatedBuilds.clear()
      pendingPackages.clear()
      await Promise.all([
        ...dirty.map((file) => rm(file, { force: true })),
        ...packages.map(pruneDeclarations),
      ])
      await run(
        process.execPath,
        [
          "node_modules/typescript-native/bin/tsc",
          "-b",
          "tsconfig.packages.json",
          "--emitDeclarationOnly",
        ],
        { cwd: fileURLToPath(new URL("./", import.meta.url)) },
      )
    } catch (error) {
      // Keep accepting edits after a type error. tsc owns whether to emit declarations.
      console.error(error.stdout || error.stderr || error.message)
    }
  }
}

/** @param {string} cwd */
async function pruneDeclarations(cwd) {
  const dist = join(cwd, "dist")
  for (const file of readdirSync(dist)) {
    if (!file.endsWith(".d.ts")) continue
    const source = join(cwd, "src", file.slice(0, -5))
    if (!existsSync(source + ".ts") && !existsSync(source + ".tsx"))
      await rm(join(dist, file), { force: true })
  }
}

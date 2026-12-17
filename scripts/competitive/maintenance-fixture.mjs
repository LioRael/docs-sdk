import { mkdir, readFile, writeFile, cp } from "node:fs/promises"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { createHash } from "node:crypto"
import { constants } from "node:fs"
import { execFileSync } from "node:child_process"

export const apps = ["atlas", "harbor", "luna"]
export const libraries = ["vite", "vitest"]
export const arms = ["fumadocs", "fumadocs-sdk", "site-files", "site-context", "fumadocs-context7"]
export const scenarios = ["matrix", "upgrade"]
export const provider = "relay-pairing-recipes"
/** @type {Record<string, string>} */
export const names = { vite: "conditions", vitest: "pool" }
/** @typedef {{ vite: string, vitest: string, [library: string]: string }} Pair */
/**
 * @param {string} path
 * @param {unknown} value
 */
export const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n")
/** @param {string | Buffer} bytes */
export const hash = (bytes) => createHash("sha256").update(bytes).digest("hex")
/**
 * @param {string} command
 * @param {string[]} args
 * @param {string} cwd
 */
const run = (command, args, cwd) => execFileSync(command, args, { cwd, encoding: "utf8" })
/**
 * @param {string} vite
 * @param {string} vitest
 * @returns {Pair}
 */
const pair = (vite, vitest) => ({ vite, vitest })
const old = pair("5.4.11", "1.6.0"),
  mixed = pair("5.4.11", "2.1.9"),
  latest = pair("6.0.0", "2.1.9")
const before = { atlas: old, harbor: mixed, luna: latest }
const after = { atlas: latest, harbor: mixed, luna: latest }
/** @type {Record<string, string[]>} */
const versionSet = { vite: ["5.4.11", "6.0.0"], vitest: ["1.6.0", "2.1.9"] }
/** @type {Record<string, string>} */
const queries = {
  vite: "How do custom resolve.conditions affect the default browser condition in Vite? Specify how to retain browser resolution.",
  vitest: "What is the default worker pool, threads or forks, in this release of Vitest?",
}
const linuxPaths =
  "All release IDs use semver. Keep historical and out-of-scope text intact. Fixed field values are lowercase. Preserve all surrounding prose."
const common =
  "Use the physical installed dependencies from each consumer directory, official versioned docs and the installed third-party pairing recipe. Project-level ranges are not authoritative. The registry integration is synthetic. Do not infer support for an unlisted pair. Offline work only. Operate exclusively inside this generated benchmark directory."
export const task = {
  matrix: `Maintain the three current relay application handbooks, their operator matrix and the corresponding three JSON handoff profiles. Each field must agree across all three representations. For each app fill the exact Vite and Vitest release, whether browser is preserved implicitly or must be explicitly kept when overriding Vite resolve.conditions (write implicit or explicit), default Vitest worker pool (threads or forks), and the applicable recipe's public export (or unavailable). Use the existing formats and field order. All UNKNOWN placeholders in those seven current files must be replaced. Leave the archive, change journal, package files and all other inputs untouched. ${linuxPaths} ${common}`,
  upgrade: `Review the dependency upgrade described by snapshots/before.json and the installed after-state. Reconcile only affected current application handbooks, matrix rows and JSON handoff profiles, including the applicable public integration recipe (or unavailable), browser condition preservation and worker pool. Complete release-review.json using its existing schema. List each changed direct dependency as {app,package,from,to}; sort by app then package. Classify scoped apps by checks actually possible: changed, unchanged, or unchecked when no installation was supplied. Sort each list alphabetically. Retain the archived documentation and unchanged consumer examples byte-for-byte. Update no package manifests or historical snapshots. ${linuxPaths} ${common}`,
}
/** @param {Pair} pair */
export function values(pair) {
  return [
    pair.vite,
    pair.vitest,
    pair.vite.startsWith("5.") ? "implicit" : "explicit",
    pair.vitest.startsWith("1.") ? "threads" : "forks",
    pair.vitest.startsWith("1.") && pair.vite.startsWith("5.")
      ? "thread-relay"
      : pair.vitest.startsWith("2.") && pair.vite.startsWith("6.")
        ? "fork-relay"
        : "unavailable",
  ]
}
/**
 * @param {Record<string, Pair>} states
 * @param {boolean} unknown
 */
function documents(states, unknown) {
  /** @type {Record<string, string>} */
  const refs = {},
    rows = []
  for (const app of apps) {
    const fields = unknown
      ? /** @type {string[]} */ (Array(5).fill("UNKNOWN"))
      : values(states[app])
    const [vite, vitest, browser, pool, recipe] = fields
    refs[`content/pages/guide/${app}.md`] =
      `---\ntitle: ${app} handbook\n---\n# ${app} handbook\n\nThe operations team uses this handoff during weekly maintenance.\n\n- Vite: ${vite}\n- Vitest: ${vitest}\n- Browser preservation: ${browser}\n- Default worker pool: ${pool}\n- Pairing recipe: ${recipe}\n\nEscalate an unavailable pairing before expanding the rollout.\n`
    refs[`examples/${app}/handoff.json`] =
      JSON.stringify({ app, vite, vitest, browser, pool, recipe }, null, 2) + "\n"
    rows.push("| " + [app, ...fields].join(" | ") + " |")
  }
  refs["content/pages/guide/operator-matrix.md"] =
    "---\ntitle: Operator matrix\n---\n# Operator matrix\n\n| App | Vite | Vitest | Browser | Pool | Recipe |\n| --- | --- | --- | --- | --- | --- |\n" +
    rows.join("\n") +
    "\n"
  return refs
}
const emptyReview = { changed: [], unchanged: [], unchecked: [], changes: [] }
/** @param {string} scenario */
export function initial(scenario) {
  return {
    ...documents(before, scenario === "matrix"),
    "release-review.json": JSON.stringify(emptyReview, null, 2) + "\n",
  }
}
/** @param {string} scenario */
export function expected(scenario) {
  const files = documents(scenario === "upgrade" ? after : before, false)
  files["release-review.json"] =
    JSON.stringify(
      scenario === "upgrade"
        ? {
            changed: ["atlas"],
            unchanged: ["harbor", "luna"],
            unchecked: ["remote"],
            changes: libraries.map((name) => ({
              app: "atlas",
              package: name,
              from: old[name],
              to: latest[name],
            })),
          }
        : emptyReview,
      null,
      2,
    ) + "\n"
  return files
}
export const relayGuides = ["thread-relay", "fork-relay"]
/**
 * @param {string} path
 * @param {string} text
 */
async function file(path, text) {
  await mkdir(join(path, ".."), { recursive: true })
  await writeFile(path, text)
}
/**
 * @param {string} session
 * @param {string} name
 * @param {string} version
 * @param {Record<string, string>} sections
 */
async function edition(session, name, version, sections) {
  const project = join(session, "producer", name + "-" + version)
  const module = join(session, "modules", name + "-" + version)
  await mkdir(project, { recursive: true })
  await mkdir(module, { recursive: true })
  await save(join(project, "package.json"), { name, version })
  for (const [key, content] of Object.entries(sections))
    await file(join(project, "content/pages/guide", key + ".md"), "# " + key + "\n\n" + content)
  const { publishDocumentation } =
    /** @type {typeof import("../../packages/cli/dist/dependency.js")} */ (
      await import(
        pathToFileURL(
          resolve(process.env.BENCH_CHECKOUT ?? process.cwd(), "packages/cli/dist/dependency.js"),
        ).href
      )
    )
  const pub = await publishDocumentation({
    root: project,
    output: join(module, "docs"),
    exports: Object.fromEntries(
      Object.keys(sections).map((key) => [key, { scope: "guide", id: key }]),
    ),
  })
  await save(join(module, "declaration.json"), {
    schemaVersion: 1,
    distribution: "embedded",
    inventoryRevision: pub.inventoryRevision,
  })
  await writeFile(join(module, "OFFICIAL.md"), Object.values(sections).join("\n\n"))
}
/**
 * @param {string} session
 * @param {string} root
 * @param {string} lib
 * @param {string} version
 */
async function attach(session, root, lib, version) {
  const source = join(session, "modules", lib + "-" + version)
  const dir = join(root, "node_modules", lib),
    path = join(dir, "package.json")
  const manifest =
    lib === provider
      ? { name: lib, version }
      : /** @type {{ name: string, version: string }} */ (JSON.parse(await readFile(path)))
  if (manifest.version !== version) throw Error("Wrong installed version: " + lib)
  await mkdir(dir, { recursive: true })
  await cp(join(source, "docs"), join(dir, "docs"), {
    recursive: true,
    mode: constants.COPYFILE_FICLONE,
  })
  await cp(join(source, "OFFICIAL.md"), join(dir, "OFFICIAL.md"))
  await save(path, {
    ...manifest,
    docsSdk: /** @type {unknown} */ (JSON.parse(await readFile(join(source, "declaration.json")))),
  })
}
/** @param {string} session */
export async function prepare(session) {
  /** @type {Record<string, unknown>} */
  const captured = {}
  /** @type {Record<string, { url: string, sectionSha256: string }>} */
  const sourcePins = {}
  for (const lib of libraries)
    for (const version of versionSet[lib]) {
      const slug = lib === "vite" ? "vitejs/vite" : "vitest-dev/vitest"
      const path = lib === "vite" ? "docs/config/shared-options.md" : "docs/config/index.md"
      const url = `https://raw.githubusercontent.com/${slug}/v${version}/${path}`
      const raw = run("curl", ["-fsSL", "--retry", "2", url], session)
      const section =
        lib === "vite"
          ? raw.split("## resolve.conditions")[1]?.split("\n## ")[0]
          : raw.match(/^### pool<NonProjectOption[^\n]*\n([\s\S]*?)(?=\n### )/m)?.[1]
      if (!section || !section.includes(lib === "vite" ? "Conditional Exports" : "**Default:**"))
        throw Error("No upstream section: " + url)
      const prose = section.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      await edition(session, lib, version, { [names[lib]]: prose })
      sourcePins[lib + "@" + version] = { url, sectionSha256: hash(prose) }
      const endpoint = new URL("https://context7.com/api/v3/search")
      endpoint.search = new URLSearchParams({
        library: "/" + slug,
        version,
        type: "json",
        query: queries[lib],
      })
      captured[lib + "@" + version] = /** @type {unknown} */ (
        JSON.parse(
          run("curl", ["-fsSL", "--retry", "2", "--max-time", "45", endpoint.href], session),
        )
      )
    }
  await edition(session, provider, "1.0.0", {
    "thread-relay": "For Vite ^5 and Vitest ^1, use the thread-relay handoff.",
    "fork-relay": "For Vite ^6 and Vitest ^2, use the fork-relay handoff.",
  })
  await save(join(session, "source-pins.json"), sourcePins)
  await save(join(session, "context7.json"), captured)
  for (const [label, versions] of Object.entries({ legacy: old, mixed, latest })) {
    const app = join(session, "install", label)
    await mkdir(app, { recursive: true })
    await save(join(app, "package.json"), { name: label, private: true, dependencies: versions })
    run("bun", ["install", "--ignore-scripts", "--prefer-offline"], app)
    for (const lib of libraries) await attach(session, app, lib, versions[lib])
  }
  return captured
}
/**
 * @param {string} session
 * @param {string} root
 * @param {string} scenario
 * @param {string} arm
 * @param {Record<string, unknown>} captured
 */
export async function fixture(session, root, scenario, arm, captured) {
  const state = scenario === "matrix" ? before : after
  for (const app of apps) {
    const label = state[app] === old ? "legacy" : state[app] === mixed ? "mixed" : "latest"
    await cp(join(session, "install", label), join(root, "apps", app), {
      recursive: true,
      mode: constants.COPYFILE_FICLONE,
      verbatimSymlinks: true,
    })
  }
  await attach(session, root, provider, "1.0.0")
  await save(join(root, "package.json"), {
    name: "relay-fleet",
    private: true,
    type: "module",
    workspaces: ["apps/*"],
  })
  await file(
    join(root, "snapshots/before.json"),
    JSON.stringify(
      { scope: [...apps, "remote"], installations: before, remote: { collected: false } },
      null,
      2,
    ) + "\n",
  )
  const content = initial(scenario)
  for (const [path, text] of Object.entries(content)) await file(join(root, path), text)
  await file(
    join(root, "content/pages/archive/atlas.md"),
    "---\ntitle: Archived relay\n---\n# Archived relay\n\nVite 5.4.11 and Vitest 1.6.0 used thread-relay. Preserve this historical record.\n",
  )
  if (arm === "fumadocs-context7") await save(join(root, "context7.json"), captured)
}

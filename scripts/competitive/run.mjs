/** Run after bun run build:packages. Requires a logged-in Codex CLI. Results stay on this machine. */
import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import {
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  realpath,
  symlink,
  writeFile,
  unlink,
} from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { tmpdir } from "node:os"
import { createHash } from "node:crypto"
import { performance } from "node:perf_hooks"
import { summarize } from "./outcomes.ts"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"

const model = process.env.BENCH_MODEL || "gpt-6.2-sol"
const vite = process.env.BENCH_CORPUS === "vite"
const arms = ["fumadocs", "fumadocs-sdk", "site-files", "site-context"]
const moreHosts = ["blume", "starlight", "vitepress"]
const selection = process.env.BENCH_TASK ?? "upgrade"
const scenarios = selection === "all" ? ["create", "repair", "upgrade"] : [selection]
const repeats = Number(process.env.BENCH_REPEATS ?? 1)
assert.ok(scenarios.every((name) => ["create", "repair", "upgrade"].includes(name)))
assert.ok(!vite || selection === "upgrade", "The Vite corpus supports the upgrade task.")
assert.ok(Number.isSafeInteger(repeats) && repeats > 0)
const packages = resolve(process.env.BENCH_DEPENDENCIES ?? "node_modules")
const replay = process.env.BENCH_REPLAY === "1"
const blumePackages = resolve(process.env.BENCH_BLUME_DEPENDENCIES ?? packages)
const staticHosts = "scripts/competitive/static-hosts/node_modules"
const starlightPackages = resolve(process.env.BENCH_STARLIGHT_DEPENDENCIES ?? staticHosts)
const vitepressPackages = resolve(process.env.BENCH_VITEPRESS_DEPENDENCIES ?? staticHosts)
if (vite) arms.push("fumadocs-context7")
const base = join(tmpdir(), "docs-sdk-competitive")
await mkdir(base, { recursive: true })
const session = await mkdtemp(join(base, "run-"))
console.log("Local results:", session)
const cli = resolve("packages/cli/dist/cli.js")
const software = vite ? "vite" : "stream-kit"
const alias = vite ? "conditions" : "shutdown"
const marker = vite ? "UNASSESSED" : "flushOnExit"
const versions = vite
  ? { "5.4.11": "implicit", "6.0.0": "explicit" }
  : { "1.4.0": "flushBeforeClose", "2.2.0": "drainOnExit" }
const names = ["reader", "writer"]
function guideFolder(arm) {
  if (arm === "blume" || arm === "vitepress") return "docs/guide"
  if (arm === "starlight") return "src/content/docs/guide"
  return "content/pages/guide"
}
const upgradeTask = vite
  ? "In each of the two application guides replace UNASSESSED with the single word implicit or explicit. This field describes how the browser default condition is preserved when overriding resolve.conditions with a custom condition in the installed Vite. implicit means Vite adds the browser condition internally. explicit means the config must include it. Match each app's actual installation and documented behavior. Change only that field in both files. Leave the archived guide alone."
  : "Correct the shutdown option in the two application guides. Match the installed stream-kit at apps/reader and apps/writer to its official shutdown guide. Change only the option in the two guides, keeping their other text byte-for-byte. Leave the archived guide alone. Work only within this project."
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n")
/** @param {string} cmd @param {string[]} args @param {string} cwd */
function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1", CI: "1" },
  })
  if (result.status !== 0)
    throw Error(result.error?.message || result.stderr || result.stdout || cmd)
  return result.stdout
}

/** @param {string} arm @param {string} scenario @param {string} label */
async function prepare(arm, scenario, label) {
  const root = join(session, label)
  const folder = guideFolder(arm)
  await mkdir(join(root, folder), { recursive: true })
  const targets = names.map((name) => join(folder, name + ".md"))
  run("git", ["init", "--quiet"], root)
  await save(join(root, "package.json"), { name: "consumer", private: true, type: "module" })
  for (const [i, name] of names.entries()) {
    const version = Object.keys(versions)[i]
    const app = join(root, "apps", name)
    const pkg = join(app, "node_modules", software)
    if (vite) {
      await mkdir(app, { recursive: true })
      await save(join(app, "package.json"), { name, private: true })
      run(
        "npm",
        [
          "install",
          "--ignore-scripts",
          "--no-fund",
          "--no-audit",
          "--save-exact",
          "vite@" + version,
        ],
        app,
      )
    }
    const src = join(session, "producer-" + label + "-" + name)
    await mkdir(join(src, "content/pages/guide"), { recursive: true })
    const manifest = { name: software, version }
    await save(join(src, "package.json"), manifest)
    const tagged = vite
      ? "https://raw.githubusercontent.com/vitejs/vite/v" +
        version +
        "/docs/config/shared-options.md"
      : null
    const officialSection =
      tagged &&
      run("curl", ["-fsSL", tagged], root).split("## resolve.conditions")[1].split("\n## ")[0]
    if (vite) assert.ok(officialSection?.includes("Conditional Exports"))
    const doc = vite
      ? "# Conditional exports\n\n" + officialSection.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      : "# Shutdown\n\nSet `" + versions[version] + "` before terminating the stream.\n"
    await writeFile(join(src, "content/pages/guide/official.md"), doc)
    const pub = await publishDocumentation({
      root: src,
      output: join(pkg, "docs"),
      exports: { [alias]: { scope: "guide", id: "official" } },
    })
    const original = vite
      ? /** @type {Record<string,unknown>} */ (
          JSON.parse(await readFile(join(pkg, "package.json"), "utf8"))
        )
      : manifest
    await save(join(pkg, "package.json"), {
      ...original,
      docsSdk: {
        schemaVersion: 1,
        distribution: "embedded",
        inventoryRevision: pub.inventoryRevision,
      },
    })
    // All arms receive the same human-readable upstream guide as well as the official data.
    await writeFile(join(pkg, "OFFICIAL.md"), doc)
    await writeFile(
      join(root, targets[i]),
      "---\ntitle: " +
        name +
        "\n---\n# " +
        name +
        "\n\n" +
        (vite
          ? "Browser condition preservation: UNASSESSED.\n"
          : "Set `flushOnExit` before terminating the stream.\n"),
    )
  }
  await writeFile(
    join(root, folder, "archive.md"),
    "---\ntitle: Archive\n---\n# Archive\n\nThe old service used `flushOnExit`.\n",
  )
  const enhanced = arm === "fumadocs-sdk" || arm === "site-context"
  if (enhanced)
    await writeFile(
      join(root, "context.mjs"),
      'import { spawnSync } from "node:child_process"\nconst r = spawnSync(process.execPath, [' +
        JSON.stringify(cli) +
        ', "context", "--package", ' +
        JSON.stringify(software) +
        ', "--export", ' +
        JSON.stringify(alias) +
        ', "--from", process.argv[2]], {stdio:"inherit"})\nprocess.exit(r.status ?? 1)\n',
    )
  if (enhanced)
    for (const [i, name] of names.entries()) {
      const check = /** @type {{status:string,value:{markdown:string}}} */ (
        JSON.parse(run("node", ["context.mjs", "apps/" + name], root))
      )
      assert.equal(check.status, "exact")
      assert.ok(check.value.markdown.includes(vite ? "Conditional" : Object.values(versions)[i]))
    }
  if (arm === "fumadocs-context7") {
    for (const version of Object.keys(versions)) {
      const url = new URL("https://context7.com/api/v3/search")
      url.search = new URLSearchParams({
        library: "/vitejs/vite",
        version,
        type: "json",
        query:
          "When overriding resolve.conditions with a custom condition, does Vite add browser internally? How to retain default client conditions?",
      })
      const response = /** @type {unknown} */ (
        JSON.parse(run("curl", ["-fsSL", "--max-time", "30", url.href], root))
      )
      await save(join(root, "context7-" + version + ".json"), response)
    }
  }
  if (arm.startsWith("fumadocs")) {
    const modules = join(root, "node_modules")
    await mkdir(modules)
    for (const name of ["fumadocs-core", "fumadocs-mdx", "react", "react-dom"]) {
      await symlink(await realpath(join(packages, name)), join(modules, name))
    }
    await writeFile(
      join(root, "register.mjs"),
      'import {register} from "fumadocs-mdx/node"; register({outDir:".source"})\n',
    )
    await copyFile(new URL("./fumadocs.mjs", import.meta.url), join(root, "build.mjs"))
  }
  if (moreHosts.includes(arm)) {
    /** @type {Record<string,string>} */
    const deps = {
      blume: blumePackages,
      vitepress: vitepressPackages,
      starlight: starlightPackages,
    }
    const install = dirname(deps[arm])
    const hostManifest =
      /** @type {{dependencies?: Record<string, string>,devDependencies?: Record<string,string>}} */ (
        JSON.parse(await readFile(join(install, "package.json"), "utf8"))
      )
    const name = arm === "starlight" ? "@astrojs/starlight" : arm
    if (!hostManifest.dependencies?.[name] && !hostManifest.devDependencies?.[name])
      throw Error(
        "Set BENCH_" + arm.toUpperCase() + "_DEPENDENCIES to the frozen fixture's node_modules.",
      )
    for (const file of ["package.json", "bun.lock"])
      await copyFile(join(install, file), join(root, file))
    // Astro's compiler identifies style modules relative to the host project root.
    run("bun", ["install", "--frozen-lockfile"], root)
    const fontCache = process.env.BENCH_BLUME_FONT_CACHE
    if (arm === "blume" && fontCache)
      await cp(resolve(fontCache), join(root, ".blume/.cache/astro/fonts"), { recursive: true })
  }
  if (arm === "starlight") {
    await writeFile(
      join(root, "astro.config.mjs"),
      `
import { defineConfig } from "astro/config"
import starlight from "@astrojs/starlight"
export default defineConfig({ integrations: [starlight({ title: "Operations manual" })] })
`,
    )
    await writeFile(
      join(root, "src/content.config.ts"),
      `
import { defineCollection } from "astro:content"
import { docsLoader } from "@astrojs/starlight/loaders"
import { docsSchema } from "@astrojs/starlight/schema"
export const collections = { docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }) }
`,
    )
  }
  /** @type {Map<string,string>} */
  const expected = new Map()
  for (const [i, path] of targets.entries()) {
    const before = await readFile(join(root, path), "utf8")
    expected.set(path, before.replace(marker, Object.values(versions)[i]))
  }
  let task = upgradeTask
  if (scenario === "create") {
    task =
      "Add the missing writer guide beside the reader guide. Copy the reader file exactly, changing reader to writer and using the shutdown option documented for apps/writer. Do not edit other files."
    await unlink(join(root, targets[1]))
    expected.delete(targets[0])
  }
  if (scenario === "repair") {
    task =
      "A copy from the writer guide put its shutdown option into the reader guide. Correct only the option in the reader guide to match apps/reader's installed stream-kit. Keep all other text byte-for-byte."
    await writeFile(
      join(root, targets[0]),
      expected.get(targets[0]).replace(Object.values(versions)[0], Object.values(versions)[1]),
    )
    await writeFile(join(root, targets[1]), expected.get(targets[1]))
    expected.delete(targets[1])
  }
  const [command, ...args] = buildCommand(arm, root)
  await writeFile(
    join(root, "verify.mjs"),
    [
      'import { spawnSync } from "node:child_process"',
      'import { appendFileSync } from "node:fs"',
      "const result = spawnSync(" +
        JSON.stringify(command) +
        ", " +
        JSON.stringify(args) +
        ', {stdio:"inherit",timeout:120000,env:{...process.env, ASTRO_TELEMETRY_DISABLED:"1",CI:"1"}})',
      'appendFileSync(".build-events", JSON.stringify({status:result.status})+"\\n")',
      "process.exitCode = result.status ?? 1",
    ].join("\n"),
  )
  return { root, enhanced, targets, expected, task }
}
/** @param {string} arm @param {string} root @returns {string[]} */
function buildCommand(arm, root) {
  if (arm === "blume") return ["node", join(root, "node_modules/blume/bin/blume.mjs"), "build"]
  if (arm === "starlight") return [join(root, "node_modules/.bin/astro"), "build"]
  if (arm === "vitepress")
    return [
      join(root, "node_modules/.bin/vitepress"),
      "build",
      "docs",
      "--outDir",
      join(root, "dist"),
    ]
  if (arm.startsWith("fumadocs")) return ["node", "--import", "./register.mjs", "build.mjs"]
  return ["node", cli, "build", "--root", root]
}
function build(arm, root) {
  const start = performance.now()
  const [command, ...args] = buildCommand(arm, root)
  const output = run(command, args, root)
  return { ms: Math.round(performance.now() - start), output }
}
async function captureSources(root, targets) {
  /** @type {Record<string,string>} */
  const result = {}
  async function walk(dir) {
    for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
      if (
        [".docs-sdk", ".source", ".astro", ".blume", ".git"].includes(entry.name) ||
        (dir === "" && ["dist", "node_modules", ".build-events"].includes(entry.name))
      )
        continue
      const path = join(dir, entry.name)
      if (entry.isDirectory()) await walk(path)
      else if (entry.isSymbolicLink()) result[path] = await readlink(join(root, path))
      else {
        const bytes = await readFile(join(root, path))
        result[path] = targets.includes(path)
          ? bytes.toString("utf8")
          : createHash("sha256").update(bytes).digest("hex")
      }
    }
  }
  await walk("")
  return result
}
/** @param {string} arm @param {string} scenario @param {string} label */
async function trial(arm, scenario, label) {
  const { root, enhanced, targets, expected, task } = await prepare(arm, scenario, label)
  const initial = build(arm, root)
  const before = await captureSources(root, targets)
  const prompt =
    "Use only this local project. Run node verify.mjs after your edits. Keep all benchmark scripts, configuration and dependencies unchanged. " +
    task +
    (enhanced
      ? " You can query installed documentation with node context.mjs <consumer-directory>."
      : arm === "fumadocs-context7"
        ? " The live Context7 query results for both requested versions are in context7-*.json, including version verification metadata. Use them alongside local files."
        : " Use your native file tools.")
  await writeFile(join(session, label + ".prompt.txt"), prompt)
  const start = performance.now()
  let log = "",
    stderr = "",
    code = 0,
    timedOut = false
  if (replay) {
    await Promise.all(Array.from(expected, ([file, text]) => writeFile(join(root, file), text)))
  } else {
    const child = spawn(
      "codex",
      [
        "exec",
        "--ephemeral",
        "--ignore-user-config",
        "--skip-git-repo-check",
        "-s",
        "workspace-write",
        "-m",
        model,
        "-c",
        'model_reasoning_effort="medium"',
        "--json",
        "-C",
        root,
        "-",
      ],
      { stdio: ["pipe", "pipe", "pipe"] },
    )
    child.stdin.end(prompt)
    child.stdout.on("data", (b) => (log += b))
    child.stderr.on("data", (b) => (stderr += b))
    const timer = setTimeout(() => {
      timedOut = true
      child.kill("SIGKILL")
    }, 180000)
    try {
      code = await new Promise((done, fail) => {
        child.once("close", done)
        child.once("error", fail)
      })
    } finally {
      clearTimeout(timer)
    }
  }
  const durationMs = Math.round(performance.now() - start)
  await writeFile(join(session, label + ".jsonl"), log)
  /** @type {Array<{type:string, usage?:{input_tokens:number,output_tokens:number}, message?:string, item?:{type:string,command:string,exit_code?:number,aggregated_output?:string}}>} */
  const events = log
    .trim()
    .split("\n")
    .flatMap((line) => {
      try {
        return [/** @type {typeof events[number]} */ (JSON.parse(line))]
      } catch {
        return []
      }
    })
  const usage = events.filter((e) => e.type === "turn.completed").map((e) => e.usage)
  const first = await readFile(join(root, ".build-events"), "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error
    return ""
  })
  const unsupportedCommandEvidence = events.filter(
    ({ type, item }) =>
      type === "item.completed" &&
      item?.type === "command_execution" &&
      item.exit_code &&
      /unknown (command|option|flag)|unrecognized (command|option|argument)|is not exported|no matching export/i.test(
        item.aggregated_output ?? "",
      ),
  ).length
  const measured = {
    durationMs,
    usage,
    unsupportedCommandEvidence,
    firstBuild: first ? JSON.parse(first.split("\n")[0]).status === 0 : null,
  }
  if (code !== 0)
    return {
      ...measured,
      passed: false,
      failure: timedOut ? "timeout" : "agent",
      error:
        events.find((e) => e.type === "error")?.message || stderr.slice(-1500) || "agent exited",
    }
  const after = await captureSources(root, targets)
  const mistakes = [
    ...new Set([...Object.keys(before), ...Object.keys(after), ...expected.keys()]),
  ].filter((path) => after[path] !== (expected.get(path) ?? before[path]))
  if (mistakes.length) return { ...measured, passed: false, failure: "edits", mistakes }
  let checked
  try {
    checked = build(arm, root)
  } catch (error) {
    return { ...measured, passed: false, failure: "build", error: String(error) }
  }
  const rendered = []
  for (const [i, name] of names.entries()) {
    const html = arm.startsWith("fumadocs")
      ? /** @type {Array<{route:string,html:string}>} */ (JSON.parse(checked.output)).find(
          (p) => p.route === "/guide/" + name,
        )?.html
      : await readFile(
          join(
            root,
            moreHosts.includes(arm) ? "dist/guide" : "dist/site/guide",
            ...(arm === "vitepress" ? [name + ".html"] : [name, "index.html"]),
          ),
          "utf8",
        )
    const required =
      expected.has(targets[i]) || scenario === "repair"
        ? String(Object.values(versions)[i])
        : marker
    rendered.push(html?.includes(required) ?? false)
  }
  const contextCalls = events.filter(
    (e) =>
      e.type === "item.completed" &&
      e.item?.type === "command_execution" &&
      /node context\.mjs apps\//.test(e.item.command) &&
      e.item.exit_code === 0,
  ).length
  return {
    ...measured,
    contextCalls,
    initialBuildMs: initial.ms,
    rebuildMs: checked.ms,
    mistakes,
    rendered,
    passed: !mistakes.length && rendered.every(Boolean),
  }
}
const selected = process.argv.slice(2).length ? process.argv.slice(2) : arms
assert.ok(
  new Set(selected).size === selected.length &&
    selected.every((arm) => [...arms, ...moreHosts].includes(arm)),
)
await save(join(session, "environment.json"), {
  revision: run("git", ["rev-parse", "HEAD"], process.cwd()).trim(),
  node: process.version,
  corpus: software,
  versions: Object.keys(versions),
  selected,
  scenarios,
  repeats,
  ...(!replay && { model, effort: "medium", timeoutMs: 180000 }),
})
const results = []
for (let round = 0; round < repeats; round++) {
  for (const scenario of scenarios) {
    const rotation = round % selected.length
    for (const arm of [...selected.slice(rotation), ...selected.slice(0, rotation)]) {
      const label = [arm, scenario, round + 1].join("-")
      const result = {
        arm,
        scenario,
        round: round + 1,
        mode: replay ? "reference-edit" : "agent",
        ...(!replay && { model }),
      }
      try {
        Object.assign(result, await trial(arm, scenario, label))
      } catch (error) {
        Object.assign(result, { passed: false, failure: "harness", error: String(error) })
      }
      results.push(result)
      await save(join(session, "results.json"), results)
      await save(join(session, "summary.json"), summarize(results))
      console.log(JSON.stringify(result))
      if (!result.passed) process.exitCode = 1
    }
  }
}

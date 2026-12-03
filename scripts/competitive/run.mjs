/** Run after bun run build:packages. Requires a logged-in Codex CLI. Results stay on this machine. */
import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  realpath,
  symlink,
  writeFile,
} from "node:fs/promises"
import { join, resolve } from "node:path"
import { tmpdir } from "node:os"
import { createHash } from "node:crypto"
import { performance } from "node:perf_hooks"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"

const model = process.env.BENCH_MODEL || "gpt-6.2-sol"
const vite = process.env.BENCH_CORPUS === "vite"
const arms = ["fumadocs", "fumadocs-sdk", "site-files", "site-context"]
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
const targets = names.map((name) => "content/pages/guide/" + name + ".md")
const task = vite
  ? "In each of the two application guides replace UNASSESSED with the single word implicit or explicit. This field describes how the browser default condition is preserved when overriding resolve.conditions with a custom condition in the installed Vite. implicit means Vite adds the browser condition internally. explicit means the config must include it. Match each app's actual installation and documented behavior. Change only that field in both files. Leave the archived guide alone."
  : "Correct the shutdown option in the two application guides. Match the installed stream-kit at apps/reader and apps/writer to its official shutdown guide. Change only the option in the two guides, keeping their other text byte-for-byte. Leave the archived guide alone. Work only within this project."
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + "\n")
function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, encoding: "utf8" })
  if (result.status !== 0) throw Error(result.stderr || result.error?.message || cmd)
  return result.stdout
}

async function prepare(arm) {
  const root = join(session, arm)
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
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
    const src = join(session, "producer-" + arm + "-" + name)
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
    const original = vite ? JSON.parse(await readFile(join(pkg, "package.json"), "utf8")) : manifest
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
    join(root, "content/pages/guide/archive.md"),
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
      const check = JSON.parse(run("node", ["context.mjs", "apps/" + name], root))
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
      const response = JSON.parse(run("curl", ["-fsSL", "--max-time", "30", url.href], root))
      await save(join(root, "context7-" + version + ".json"), response)
    }
  }
  if (arm.startsWith("fumadocs")) {
    const modules = join(root, "node_modules")
    await mkdir(modules)
    for (const name of ["fumadocs-core", "fumadocs-mdx", "react", "react-dom"]) {
      await symlink(await realpath(resolve("node_modules", name)), join(modules, name))
    }
    await writeFile(
      join(root, "register.mjs"),
      'import {register} from "fumadocs-mdx/node"; register({outDir:".source"})\n',
    )
    await copyFile(new URL("./fumadocs.mjs", import.meta.url), join(root, "build.mjs"))
  }
  return { root, enhanced }
}
function build(arm, root) {
  const start = performance.now()
  const output = arm.startsWith("fumadocs")
    ? run("node", ["--import", "./register.mjs", "build.mjs"], root)
    : run("node", [cli, "build", "--root", root], root)
  return { ms: Math.round(performance.now() - start), output }
}
async function captureSources(root) {
  const result = {}
  async function walk(dir) {
    for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
      if (
        [".docs-sdk", ".source", ".git"].includes(entry.name) ||
        (dir === "" && entry.name === "dist")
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
async function trial(arm) {
  const { root, enhanced } = await prepare(arm)
  const initial = build(arm, root)
  const before = await captureSources(root)
  const prompt =
    task +
    (enhanced
      ? " You can query installed documentation with node context.mjs <consumer-directory>."
      : arm === "fumadocs-context7"
        ? " The live Context7 query results for both requested versions are in context7-*.json, including version verification metadata. Use them alongside local files."
        : " Use your native file tools.")
  const start = performance.now()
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
  let log = "",
    stderr = ""
  child.stdout.on("data", (b) => (log += b))
  child.stderr.on("data", (b) => (stderr += b))
  const timer = setTimeout(() => child.kill("SIGTERM"), 180000)
  const code = await new Promise((done, fail) => {
    child.once("exit", done)
    child.once("error", fail)
  })
  clearTimeout(timer)
  const durationMs = Math.round(performance.now() - start)
  await writeFile(join(session, arm + ".jsonl"), log)
  const events = log
    .trim()
    .split("\n")
    .flatMap((line) => {
      try {
        return [JSON.parse(line)]
      } catch {
        return []
      }
    })
  if (code !== 0)
    return {
      arm,
      durationMs,
      error: events.find((e) => e.type === "error")?.message || stderr.slice(-1500) || "timeout",
    }
  const after = await captureSources(root)
  const mistakes = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((path) => {
    const i = targets.indexOf(path)
    return (
      after[path] !==
      (i === -1 ? before[path] : before[path].replace(marker, Object.values(versions)[i]))
    )
  })
  const checked = build(arm, root)
  const rendered = []
  for (const [i, name] of names.entries()) {
    const html = arm.startsWith("fumadocs")
      ? JSON.parse(checked.output).find((p) => p.route === "/guide/" + name)?.html
      : await readFile(join(root, "dist/site/guide", name, "index.html"), "utf8")
    rendered.push(html?.includes(Object.values(versions)[i]) ?? false)
  }
  const usage = events.filter((e) => e.type === "turn.completed").map((e) => e.usage)
  const contextCalls = events.filter(
    (e) =>
      e.type === "item.completed" &&
      e.item?.type === "command_execution" &&
      /node context\.mjs apps\//.test(e.item.command) &&
      e.item.exit_code === 0,
  ).length
  return {
    arm,
    model,
    contextCalls,
    durationMs,
    initialBuildMs: initial.ms,
    rebuildMs: checked.ms,
    mistakes,
    rendered,
    usage,
    passed: !mistakes.length && rendered.every(Boolean),
  }
}
const results = []
for (const arm of process.argv.slice(2).length ? process.argv.slice(2) : arms) {
  assert.ok(arms.includes(arm))
  results.push(await trial(arm))
  await save(join(session, "results.json"), results)
  console.log(JSON.stringify(results.at(-1)))
}

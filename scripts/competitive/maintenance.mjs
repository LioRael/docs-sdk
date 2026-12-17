/** Use only public package data and the generated relay fleet in model sessions. */
import assert from "node:assert/strict"
import { spawn, execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, writeFile, readdir, rm, rename } from "node:fs/promises"
import { join, resolve } from "node:path"
import { tmpdir } from "node:os"
import { setTimeout as delay } from "node:timers/promises"
import { render } from "./maintenance-render.mjs"
import { grade } from "./maintenance-grade.mjs"
import {
  apps,
  libraries,
  provider,
  relayGuides,
  names,
  arms,
  scenarios,
  task,
  expected,
  fixture,
  prepare,
  save,
  hash,
} from "./maintenance-fixture.mjs"

const checkout = resolve(process.env.BENCH_CHECKOUT ?? process.cwd()),
  cli = join(checkout, "packages/cli/dist/cli.js")
const model = "gpt-6.2-sol",
  reasoning = "medium",
  timeoutMs = 180000,
  repeats = 2
const session = process.env.BENCH_SESSION || (await mkdtemp(join(tmpdir(), "docs-maintenance-")))
console.log("Local results:", session)
/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {string} cwd
 */
const command = (cmd, args, cwd) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 })
const captured = process.env.BENCH_SESSION
  ? /** @type {Record<string, unknown>} */ (
      JSON.parse(await readFile(join(session, "context7.json")))
    )
  : await prepare(session)
/** @type {unknown[]} */
const results = []
const contextClient = `import { randomUUID } from "node:crypto"
import { readFile, writeFile, rename, rm } from "node:fs/promises"
import { setTimeout as delay } from "node:timers/promises"
const path = ".context-requests/" + randomUUID()
await writeFile(path + ".tmp", JSON.stringify(process.argv.slice(2)))
await rename(path + ".tmp", path + ".request")
for (let i = 0; i < 1000; i++) {
  try { const response = await readFile(path + ".answer", "utf8"); console.log(response); await rm(path + ".answer"); process.exit(0) }
  catch (err) { if (err.code !== "ENOENT") throw err }
  await delay(25)
}
throw new Error("No local Context response")
`

// Host only receives a closed set of local operations and app names. No URL or project path can be supplied.
/**
 * @param {string} root
 * @param {string} operation
 * @param {string} [app]
 */
function query(root, operation, app) {
  if (operation === "check" && app === undefined)
    return command("node", [cli, "check", "--root", root], root)
  if (operation === "batch" && app === undefined) {
    const batch = {
      view: "sources",
      from: apps.map((app) => "apps/" + app),
      queries: [
        ...libraries.map((name) => ({ package: name, export: names[name] })),
        ...relayGuides.map((name) => ({ package: provider, export: name })),
      ],
    }
    return command("node", [cli, "context", "--batch", JSON.stringify(batch), "--root", root], root)
  }
  if (!apps.includes(app)) throw new Error("Choose atlas, harbor, or luna.")
  if (operation === "pairing")
    return command(
      "node",
      [
        cli,
        "context",
        "--batch",
        JSON.stringify({
          view: "sources",
          from: ["apps/" + app],
          queries: relayGuides.map((name) => ({ package: provider, export: name })),
        }),
        "--root",
        root,
      ],
      root,
    )
  const args = libraries.includes(operation)
    ? ["--package", operation, "--export", names[operation]]
    : null
  if (!args) throw new Error("Choose vite, vitest, pairing, or check.")
  return command("node", [cli, "context", ...args, "--from", "apps/" + app, "--root", root], root)
}
async function broker(root, control) {
  const dir = join(root, ".context-requests")
  while (!control.stop) {
    for (const name of await readdir(dir)) {
      if (!/^[a-f0-9-]{36}\.request$/.test(name)) continue
      const path = join(dir, name)
      let reply
      try {
        const args = /** @type {unknown} */ (JSON.parse(await readFile(path)))
        if (!Array.isArray(args) || args.length > 2) throw Error("Invalid request")
        reply = query(root, ...args)
        control.calls.push(args)
      } catch (error) {
        reply = JSON.stringify({ error: String(error).slice(0, 500) })
      }
      await rm(path)
      await writeFile(path + ".tmp", reply)
      await rename(path + ".tmp", path.replace(".request", ".answer"))
    }
    await delay(25)
  }
}
/**
 * @param {string} scenario
 * @param {string} arm
 * @param {number} round
 */
async function setupTrial(scenario, arm, round) {
  const label = [scenario, round, arm].join("-"),
    root = join(session, label)
  await mkdir(root)
  await fixture(session, root, scenario, arm, captured)
  const enhanced = arm === "site-context" || arm === "fumadocs-sdk"
  if (enhanced) {
    await mkdir(join(root, ".context-requests"))
    await writeFile(join(root, "context.mjs"), contextClient)
  }
  command("git", ["init", "-q"], root)
  command("git", ["-c", "core.hooksPath=/dev/null", "add", "-f", "."], root)
  command(
    "git",
    [
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "user.name=Benchmark",
      "-c",
      "user.email=benchmark@example.invalid",
      "-c",
      "commit.gpgSign=false",
      "commit",
      "-qm",
      "Generated baseline",
    ],
    root,
  )
  const baseline = command("git", ["rev-parse", "HEAD"], root).trim()
  return { scenario, arm, round, label, root, enhanced, baseline }
}
/** @param {Awaited<ReturnType<typeof setupTrial>>} setup */
async function trial({ scenario, arm, round, label, root, enhanced, baseline }) {
  const control = { stop: false, calls: [] }
  const serving = enhanced ? broker(root, control) : Promise.resolve()
  const prompt =
    task[scenario] +
    (enhanced
      ? " Optional local Docs SDK tools: node context.mjs batch reads physical installation paths, verified Markdown and named pairing guides for all three apps in one call, or node context.mjs <vite|vitest|pairing> <app-name> or node context.mjs check. All ordinary source files remain available."
      : arm === "fumadocs-context7"
        ? " Context7's public versioned responses for these installations are available in context7.json. You may use all local sources."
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
      "-c",
      'web_search="disabled"',
      "--json",
      "-C",
      root,
      "-",
    ],
    { cwd: root, stdio: ["pipe", "pipe", "pipe"] },
  )
  child.stdin.end(prompt)
  let output = "",
    stderr = "",
    timedOut = false
  child.stdout.on("data", (b) => (output += b))
  child.stderr.on("data", (b) => (stderr += b))
  const timer = setTimeout(() => {
    timedOut = true
    child.kill("SIGTERM")
  }, timeoutMs)
  const code = await /** @type {Promise<number | null>} */ (
    new Promise((done, fail) => {
      child.once("close", done)
      child.once("error", fail)
    })
  )
  const elapsedMs = Math.round(performance.now() - start)
  clearTimeout(timer)
  control.stop = true
  await serving
  await writeFile(join(session, label + ".jsonl"), output)
  await save(join(session, label + ".completion.json"), {
    code,
    elapsedMs,
    timedOut,
    calls: control.calls,
  })
  const events = output
    .trim()
    .split("\n")
    .flatMap((line) => {
      try {
        return [
          /** @type {{ type?: string, usage?: Record<string, number>, message?: string }} */ (
            JSON.parse(line)
          ),
        ]
      } catch {
        return []
      }
    })
  const usage = events.filter((e) => e.type === "turn.completed").map((e) => e.usage)
  const truth = expected(scenario)
  const changed = command("git", ["diff", "--no-renames", "--name-only", baseline], root)
    .trim()
    .split("\n")
    .filter(Boolean)
  const created = command("git", ["ls-files", "--others", "-z"], root).split("\0").filter(Boolean)
  const unexpected = [...changed, ...created].filter(
    (p) => !Object.hasOwn(truth, p) && !p.startsWith(".context-requests/"),
  )
  const observed = {}
  for (const path of Object.keys(truth))
    observed[path] = await readFile(join(root, path), "utf8").catch((error) => {
      if (error.code === "ENOENT") return null
      throw error
    })
  const {
    wrong,
    missed,
    unexpected: collateral,
  } = grade(scenario, observed, unexpected, false, false)
  // Render only recognized fixture Markdown, avoiding the execution of novel MDX or tool code.
  let renderMs = null,
    rendered = false
  if (![...wrong, ...missed, ...collateral].some((path) => path.startsWith("content/"))) {
    const built = await render(root, arm, join(session, "render-" + label), checkout)
    renderMs = built.ms
    rendered = [...apps, "operator-matrix"].every((id) => {
      const page = built.pages.find((p) => p.route.replace(/\/$/, "") === "/guide/" + id)
      const affected = id === "operator-matrix" ? apps : [id]
      return (
        page &&
        !page.html.includes("UNKNOWN") &&
        affected.every((app) =>
          Object.values(JSON.parse(truth[`examples/${app}/handoff.json`])).every((value) =>
            page.html.includes(value),
          ),
        )
      )
    })
  }
  const row = {
    scenario,
    arm,
    round,
    model,
    reasoning,
    timeoutMs,
    elapsedMs,
    timedOut,
    code,
    passed:
      code === 0 && !timedOut && !wrong.length && !missed.length && !collateral.length && rendered,
    wrong,
    missed,
    unexpected: collateral,
    rendered,
    renderMs,
    usage,
    calls: control.calls,
    traceSha256: hash(output),
    ...(!usage.length && {
      unavailableUsage:
        events.find((e) => e.type === "error")?.message ??
        (timedOut ? "timed out before usage was returned" : stderr.slice(-300)),
    }),
  }
  await save(join(session, label + ".result.json"), row)
  console.log(JSON.stringify(row))
  return row
}
if (process.env.BENCH_PREPARE_ONLY) {
  for (const scenario of scenarios) {
    const root = join(session, "preflight-" + scenario)
    await mkdir(root)
    await fixture(session, root, scenario, "site-context", captured)
    for (const app of apps) {
      for (const op of libraries) {
        const answer = /** @type {{ status: string }} */ (JSON.parse(query(root, op, app)))
        assert.equal(answer.status, "exact")
      }
      const pairing = /** @type {{
        status: string
        consumers: { from: string, results: number[] }[]
        evidence: { status: string }[]
        queries: { export: string }[]
      }} */ (JSON.parse(query(root, "pairing", app)))
      assert.equal(pairing.status, "resolved")
      assert.equal(pairing.consumers[0].from, "apps/" + app)
      const guides = pairing.consumers[0].results.flatMap((index, position) =>
        pairing.evidence[index].status === "exact" ? [pairing.queries[position].export] : [],
      )
      const { recipe } = /** @type {{ recipe: string }} */ (
        JSON.parse(expected(scenario)[`examples/${app}/handoff.json`])
      )
      assert.deepEqual(guides, recipe === "unavailable" ? [] : [recipe])
    }
    for (const [path, value] of Object.entries(expected(scenario)))
      await writeFile(join(root, path), value)
    for (const arm of ["fumadocs", "site-context"]) {
      const built = await render(
        root,
        arm,
        join(session, "preflight-render-" + scenario + arm),
        checkout,
      )
      assert.ok(built.pages.some((p) => p.html.includes("fork-relay")))
    }
  }
} else {
  for (let round = 1; round <= repeats; round++)
    for (const scenario of scenarios) {
      const order = round === 1 ? arms : [...arms].reverse()
      const prior = await readdir(session)
      const labels = arms.map((arm) => [scenario, round, arm].join("-"))
      if (labels.every((label) => prior.includes(label + ".result.json"))) {
        results.push(
          ...(await Promise.all(
            labels.map(
              async (label) =>
                /** @type {unknown} */ (
                  JSON.parse(await readFile(join(session, label + ".result.json")))
                ),
            ),
          )),
        )
        continue
      }
      const stale = prior.filter((name) =>
        labels.some(
          (label) => name === label || name.startsWith(label + ".") || name === "render-" + label,
        ),
      )
      if (stale.length) {
        const archived = await mkdtemp(join(session, "interrupted-" + scenario + "-" + round + "-"))
        for (const name of stale) await rename(join(session, name), join(archived, name))
      }
      // Four balanced blocks, all five isolated arms start in each block. Timing includes provider queueing.
      const setups = await Promise.all(order.map((arm) => setupTrial(scenario, arm, round)))
      const completed = await Promise.allSettled(setups.map(trial))
      const incomplete = /** @type {PromiseRejectedResult[]} */ (
        completed.filter((item) => item.status === "rejected")
      )
      if (incomplete.length)
        throw new AggregateError(
          incomplete.map((item) => /** @type {unknown} */ (item.reason)),
          "Incomplete benchmark block",
        )
      results.push(
        ...completed.map(
          (item) =>
            /** @type {PromiseFulfilledResult<Awaited<ReturnType<typeof trial>>>} */ (item).value,
        ),
      )
      await save(join(session, "results.json"), results)
    }
}

/** Optionally rebuild published, oracle-matching content with actual frameworks; no model or network access required. */
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { tmpdir } from "node:os"
import { pathToFileURL } from "node:url"
import { apps, expected, hash } from "./maintenance-fixture.mjs"

/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {string} cwd
 */
const command = (cmd, args, cwd) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 })

/**
 * @param {string} root
 * @param {string} arm
 * @param {string} outputRoot
 * @param {string} checkout
 */
export async function render(root, arm, outputRoot, checkout) {
  const cli = join(checkout, "packages/cli/dist/cli.js")
  await mkdir(outputRoot, { recursive: true })
  await cp(join(root, "content"), join(outputRoot, "content"), { recursive: true })
  if (arm.startsWith("fumadocs")) {
    await mkdir(join(outputRoot, "node_modules"))
    for (const name of ["fumadocs-core", "fumadocs-mdx", "react", "react-dom"])
      await symlink(
        await realpath(join(checkout, "node_modules", name)),
        join(outputRoot, "node_modules", name),
      )
    await writeFile(
      join(outputRoot, "register.mjs"),
      'import {register} from "fumadocs-mdx/node"; register({outDir:".source"})\n',
    )
    await cp(new URL("./fumadocs.mjs", import.meta.url), join(outputRoot, "build.mjs"))
  }
  const start = performance.now()
  /** @type {{ route: string, html: string }[]} */
  let pages
  if (arm.startsWith("fumadocs"))
    pages = /** @type {{ route: string, html: string }[]} */ (
      JSON.parse(command("node", ["--import", "./register.mjs", "build.mjs"], outputRoot))
    )
  else {
    command("node", [cli, "build", "--root", outputRoot], outputRoot)
    pages = await Promise.all(
      [...apps, "operator-matrix"].map(async (id) => ({
        route: "/guide/" + id,
        html: await readFile(join(outputRoot, "dist/site/guide", id, "index.html"), "utf8"),
      })),
    )
  }
  return { ms: Math.round(performance.now() - start), pages }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const path = process.argv[2]
  if (!path) throw Error("Supply a maintenance receipt path.")
  const receipt =
    /** @type {{ content: Record<string, string>, trials: { rendered: unknown, scenario: string, arm: string, files: Record<string, string> }[] }} */ (
      JSON.parse(await readFile(path))
    )
  const checkout = resolve(process.env.BENCH_CHECKOUT ?? process.cwd())
  const scratch = await mkdtemp(join(tmpdir(), "docs-render-audit-"))
  const builds = new Map()
  let checked = 0
  try {
    for (const t of receipt.trials) {
      if (!t.rendered) continue
      const truth = expected(t.scenario)
      const content = Object.entries(truth).filter(([path]) => path.startsWith("content/"))
      for (const [path, wanted] of content) {
        assert.equal(receipt.content[t.files[path]], wanted)
        assert.equal(t.files[path], hash(wanted))
      }
      const group = [
        t.arm.startsWith("fumadocs") ? "fumadocs" : "site",
        ...content.map(([p]) => t.files[p]),
      ].join("/")
      if (!builds.has(group)) {
        const root = await mkdtemp(join(scratch, "input-"))
        for (const [path] of content) {
          await mkdir(join(root, path, ".."), { recursive: true })
          await writeFile(join(root, path), receipt.content[t.files[path]])
        }
        const built = await render(root, t.arm, await mkdtemp(join(scratch, "build-")), checkout)
        for (const id of [...apps, "operator-matrix"]) {
          const page = built.pages.find((p) => p.route.replace(/\/$/, "") === "/guide/" + id)
          assert.ok(page && !page.html.includes("UNKNOWN"))
          for (const app of id === "operator-matrix" ? apps : [id])
            for (const value of Object.values(JSON.parse(truth[`examples/${app}/handoff.json`])))
              assert.ok(page.html.includes(value), `Missing ${value} in ${page.route}`)
        }
        builds.set(group, built.ms)
      }
      checked++
    }
    console.log(JSON.stringify({ verifiedTrials: checked, uniqueBuilds: builds.size }))
  } finally {
    await rm(scratch, { recursive: true, force: true })
  }
}

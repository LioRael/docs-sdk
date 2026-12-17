import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "parse5"

const repo = fileURLToPath(new URL("../../", import.meta.url))
const [installed, output, repeat = "3"] = process.argv.slice(2)
if (!installed || !output || !Number.isSafeInteger(+repeat) || +repeat < 1)
  throw new Error(
    "Usage: node scripts/competitive/blume-maintenance.mjs <installed-blume-project> <results.json> [rounds]",
  )
const blume = resolve(installed),
  bin = join(blume, "node_modules/blume/bin/blume.mjs")
/**
 * @typedef {{
 *   nodeName?: string,
 *   tagName?: string,
 *   value?: string,
 *   attrs?: { name: string, value: string }[],
 *   childNodes?: HtmlNode[],
 * }} HtmlNode
 */
const pkg = /** @type {{ version: string }} */ (
  JSON.parse(await readFile(join(blume, "node_modules/blume/package.json"), "utf8"))
)
assert.equal(pkg.version, "2.2.7")
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex")
const page = (title, description, text) =>
  "---\ntitle: " + title + "\ndescription: " + description + "\n---\n\n" + text + "\n"
const original = {
  overview: page(
    "Release handbook",
    "The release process.",
    "Three steps carry a release from approval to close.\n\nVisit [deployment](/guide/deploy/) and [rollback](/guide/rollback/).",
  ),
  deploy: page(
    "Deployment",
    "Deploy the release.",
    "## Approval\n\nThe release captain starts the rollout at ten percent.",
  ),
  rollback: page(
    "Rollback",
    "Recover the prior version.",
    "## Recovery\n\nRestore the previous image before reopening traffic.",
  ),
}
const updated = {
  ...original,
  overview:
    original.overview +
    "\nComplete the [operator handoff](/guide/handoff/) before closing the release.\n",
  deploy: original.deploy.replace("ten percent", "twenty percent"),
  handoff: page(
    "Operator handoff",
    "Close the release.",
    "## Receipt\n\nRecord the deployment receipt in the shift log.\n\nReturn to the [release handbook](/guide/overview/).",
  ),
}
const fingerprint = (value) => hash(JSON.stringify(Object.entries(value).sort()))
/**
 * @param {string} root
 * @param {string} product
 * @param {string} action
 */
const run = (root, product, action) => {
  const executable = product === "blume" ? bin : join(repo, "packages/cli/dist/cli.js")
  const args = [action]
  const start = performance.now()
  const result = spawnSync(process.execPath, [executable, ...args], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, CI: "1", ASTRO_TELEMETRY_DISABLED: "1", NO_COLOR: "1" },
    maxBuffer: 16 * 1024 * 1024,
    timeout: 180_000,
  })
  const ms = Math.round(performance.now() - start)
  if (result.error) throw result.error
  if (result.status !== 0)
    throw new Error(product + " " + action + "\n" + result.stdout + "\n" + result.stderr)
  return {
    command: (product === "blume" ? "blume" : "docs") + " " + action,
    exitCode: result.status,
    ms,
  }
}
/**
 * @param {string} directory
 * @param {string} [prefix]
 * @returns {Promise<string[]>}
 */
async function files(directory, prefix = "") {
  /** @type {string[]} */
  const list = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(prefix, entry.name)
    if (entry.isDirectory()) list.push(...(await files(join(directory, entry.name), path)))
    else if (entry.isFile()) list.push(path)
  }
  return list.sort()
}
/**
 * @param {HtmlNode} node
 * @returns {string}
 */
function visible(node) {
  if (["script", "style", "template"].includes(node.tagName)) return ""
  return node.nodeName === "#text" ? node.value : (node.childNodes ?? []).map(visible).join(" ")
}
/**
 * @param {HtmlNode} node
 * @returns {string[]}
 */
function links(node) {
  const href = node.tagName === "a" && node.attrs?.find((item) => item.name === "href")?.value
  return [...(href ? [href] : []), ...(node.childNodes ?? []).flatMap(links)]
}
/**
 * @param {string} root
 * @param {string} product
 * @param {boolean} edited
 */
async function verify(root, product, edited) {
  const dist = join(root, product === "blume" ? "dist" : "dist/site")
  const paths = await files(dist)
  const manifest =
    product === "docs-sdk"
      ? /** @type {import("@docs-sdk-dev/reader").Manifest} */ (
          JSON.parse(await readFile(join(dist, "manifest.json"), "utf8"))
        )
      : undefined
  const evidence = []
  for (const [id, needle] of Object.entries({
    overview: edited ? "before closing the release" : "from approval to close",
    deploy: edited ? "twenty percent" : "ten percent",
    rollback: "before reopening traffic",
    ...(edited && { handoff: "in the shift log" }),
  })) {
    const route = "guide/" + id
    const htmlFile = [route + "/index.html", route + ".html"].find((file) => paths.includes(file))
    assert.ok(
      htmlFile,
      "missing HTML " + route + ": " + paths.filter((file) => file.includes(id)).join(", "),
    )
    const markdownFile =
      manifest?.documents.find(
        (entry) => entry.identity.scope === "guide" && entry.identity.id === id,
      )?.markdown ??
      [route + ".md", route + "/index.md", route + ".md/index.html"].find((file) =>
        paths.includes(file),
      )
    assert.ok(
      markdownFile,
      "missing Markdown " + route + ": " + paths.filter((file) => file.includes(id)).join(", "),
    )
    const html = await readFile(join(dist, htmlFile), "utf8"),
      markdown = await readFile(join(dist, markdownFile), "utf8")
    const tree = parse(html)
    assert.ok(visible(tree).includes(needle), htmlFile)
    assert.ok(markdown.includes(needle), markdownFile)
    if (edited && id === "deploy")
      assert.ok(!markdown.includes("ten percent") && !visible(tree).includes("ten percent"))
    if (edited && id === "overview") {
      assert.ok(
        links(tree).some(
          (href) =>
            new URL(href, "https://fixture.example/guide/overview/").pathname.replace(/\/$/, "") ===
            "/guide/handoff",
        ),
      )
      assert.match(markdown, /\[operator handoff\]\(\/guide\/handoff\/?\)/)
    }
    evidence.push({
      route: "/" + route + "/",
      html: htmlFile,
      markdown: markdownFile,
      expectedText: needle,
      htmlBytes: Buffer.byteLength(html),
      markdownBytes: Buffer.byteLength(markdown),
    })
  }
  return evidence
}
const scratch = await mkdtemp(join(tmpdir(), "blume-docs-maintenance-"))
const results = []
try {
  for (let round = 1; round <= +repeat; round++) {
    for (const product of round % 2 ? ["blume", "docs-sdk"] : ["docs-sdk", "blume"]) {
      const root = join(scratch, product + "-" + round)
      const dir = join(root, product === "blume" ? "docs/guide" : "content/pages/guide")
      await mkdir(dir, { recursive: true })
      await writeFile(join(root, "package.json"), JSON.stringify({ private: true, type: "module" }))
      await symlink(
        join(product === "blume" ? blume : repo, "node_modules"),
        join(root, "node_modules"),
        "dir",
      )
      for (const [id, text] of Object.entries(original))
        await writeFile(join(dir, id + ".md"), text)
      const check = product === "blume" ? "validate" : "check"
      const initialCheck = run(root, product, check),
        initialBuild = run(root, product, "build")
      const initialArtifacts = await verify(root, product, false)
      for (const [id, text] of Object.entries(updated))
        if (original[id] !== text) await writeFile(join(dir, id + ".md"), text)
      const updatedCheck = run(root, product, check),
        updatedBuild = run(root, product, "build")
      const updatedArtifacts = await verify(root, product, true)
      results.push({
        round,
        product,
        initialCheck,
        initialBuild,
        updatedCheck,
        updatedBuild,
        initialArtifacts,
        updatedArtifacts,
      })
      console.error(product, round, updatedCheck.ms, updatedBuild.ms)
    }
  }
  const git = spawnSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" })
  const lockfiles = {}
  for (const name of ["package-lock.json", "bun.lock"]) {
    const bytes = await readFile(join(blume, name)).catch(() => undefined)
    if (bytes) lockfiles[name] = hash(bytes)
  }
  const report = {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    docsSdkCommit: git.stdout.trim(),
    blumeVersion: pkg.version,
    blumeTagCommit: "682850524cd1afd697c8eea0b8d34c49a81cf012",
    blumeLockSha256: lockfiles,
    corpus: { initial: fingerprint(original), updated: fingerprint(updated) },
    results,
  }
  await mkdir(dirname(resolve(output)), { recursive: true })
  await writeFile(output, JSON.stringify(report, null, 2) + "\n")
} finally {
  await rm(scratch, { recursive: true, force: true })
}

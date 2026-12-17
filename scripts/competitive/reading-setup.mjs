/** Prepare two isolated production builds. Run from a built Docs SDK checkout. */
import { execFileSync } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { performance } from "node:perf_hooks"

const checkout = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), "docs-reading-"))
console.log(scratch)
const upstream = "910b8486cb0ff87ff443e35fd6e604b881698ddb"
/**
 * @param {string} cmd
 * @param {string[]} args
 * @param {string} cwd
 */
const run = (cmd, args, cwd) =>
  execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  })
const elapsed = (fn) => {
  const start = performance.now()
  fn()
  return Math.round(performance.now() - start)
}
const docs = join(scratch, "site"),
  fuma = join(scratch, "fumadocs"),
  clone = join(scratch, "upstream")
await Promise.all([docs, clone].map((path) => mkdir(path)))
run("git", ["init", "--quiet"], clone)
run(
  "git",
  [
    "fetch",
    "--depth=1",
    "--filter=blob:none",
    "https://github.com/fuma-nama/fumadocs.git",
    upstream,
  ],
  clone,
)
run("git", ["sparse-checkout", "set", "examples/next-min"], clone)
run("git", ["checkout", "--quiet", "FETCH_HEAD"], clone)
await cp(join(clone, "examples/next-min"), fuma, { recursive: true })
await rm(join(fuma, "content/docs"), { recursive: true })
const corpus = {
  overview: [
    "Overview",
    "Read the field guide before starting the relay.",
    "## First run\n\nOpen the Recovery guide to inspect the retry command.",
  ],
  recovery: [
    "Recovery",
    "Resume an interrupted relay.",
    "## Retry window\n\nThe retry window lasts 45 seconds.\n\n## Replay command\n\n```sh\nrelay replay --safe\n```",
  ],
  maintenance: [
    "Maintenance",
    "Service the relay.",
    "## Rotation\n\nRotate the service credentials quarterly.",
  ],
}
for (const [root, directory] of [
  [docs, "content/pages/guide"],
  [fuma, "content/docs"],
]) {
  await mkdir(join(root, directory), { recursive: true })
  for (const [id, [title, description, body]] of Object.entries(corpus)) {
    const source = `---\ntitle: ${title}\ndescription: ${description}\n---\n\n${body}\n`
    await writeFile(join(root, directory, id + (root === docs ? ".md" : ".mdx")), source)
  }
}
const fumaPkg =
  /** @type {{ dependencies: Record<string, string>, devDependencies: Record<string, string> }} */ (
    JSON.parse(await readFile(join(fuma, "package.json"), "utf8"))
  )
Object.assign(fumaPkg.dependencies, {
  "fumadocs-core": "16.19.7",
  "fumadocs-mdx": "15.6.4",
  "fumadocs-ui": "npm:@fumadocs/base-ui@16.19.7",
})
fumaPkg.devDependencies["@types/node"] = "22.20.5"
for (const deps of [fumaPkg.dependencies, fumaPkg.devDependencies]) {
  for (const name in deps) deps[name] = deps[name].replace(/^\^/, "")
}
await writeFile(join(fuma, "package.json"), JSON.stringify(fumaPkg, null, 2))
const layout = join(fuma, "app/layout.tsx")
await writeFile(
  layout,
  (await readFile(layout, "utf8"))
    .replace(/import \{ Inter \} from 'next\/font\/google';[\s\S]*?\}\);/, "")
    .replace(" className={inter.className}", ""),
)
const archive = join(scratch, "tarballs")
await mkdir(archive)
const local = [
  "reader",
  "linker",
  "core",
  "cli",
  "node",
  "openapi",
  "web",
  "solid",
  "typescript",
  "site",
]
const packed = /** @type {{ name: string, filename: string }[]} */ (
  JSON.parse(
    run(
      "npm",
      [
        "pack",
        "--json",
        "--pack-destination",
        archive,
        ...local.flatMap((name) => ["--workspace", "@docs-sdk-dev/" + name]),
      ],
      checkout,
    ),
  )
)
const tarballs = Object.fromEntries(
  Object.values(packed).map(
    (pkg) => /** @type {const} */ ([pkg.name, "file:" + join(archive, pkg.filename)]),
  ),
)
const site = "@docs-sdk-dev/site"
const { [site]: entry, ...overrides } = tarballs
await writeFile(
  join(docs, "package.json"),
  JSON.stringify({ private: true, type: "module", dependencies: { [site]: entry }, overrides }),
)
const sdkRevision = run("git", ["rev-parse", "HEAD"], checkout).trim()
const results = {}
for (const [name, root, build] of [
  ["fumadocs", fuma, ["next", "build"]],
  ["site", docs, ["docs-site", "build"]],
]) {
  if (name === "fumadocs")
    await cp(new URL("./reading-fumadocs.lock", import.meta.url), join(root, "bun.lock"))
  const installMs = elapsed(() =>
    run(
      "bun",
      ["install", "--prefer-offline", ...(name === "fumadocs" ? ["--frozen-lockfile"] : [])],
      root,
    ),
  )
  const lock = run("bun", ["pm", "ls", "--all"], root).trim().split("\n")
  const installKiB = Number(run("du", ["-sk", "node_modules"], root).split(/\s/)[0])
  const buildMs = elapsed(() =>
    run(join(root, "node_modules/.bin", build[0]), build.slice(1), root),
  )
  results[name] = { installMs, installKiB, packageTreeLines: lock.length - 1, buildMs }
}
await writeFile(
  join(scratch, "setup.json"),
  JSON.stringify({ upstream, node: process.version, sdk: sdkRevision, results }, null, 2),
)
console.log(JSON.stringify(results))

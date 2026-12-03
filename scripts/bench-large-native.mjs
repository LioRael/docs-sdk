import { spawn, execFile } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { promisify } from "node:util"
import { pathToFileURL } from "node:url"

const exec = promisify(execFile)
const [arg = process.cwd(), size = "1000", trials = "5"] = process.argv.slice(2)
const checkout = resolve(arg)
const pages = Number(size)
if (!Number.isSafeInteger(pages) || pages < 101)
  throw new Error("Use at least 101 pages for the large navigation benchmark.")
const cli = join(checkout, "packages/cli/dist/cli.js")
const next = join(checkout, "node_modules/next/dist/bin/next")
const { createProject } = await import(
  pathToFileURL(join(checkout, "packages/create/dist/index.js")).href
)
const work = join(checkout, ".docs-sdk")
await mkdir(work, { recursive: true })
const corpus = await mkdtemp(join(work, "large-hosts-"))
const env = { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" }
const children = []

async function timed(host, phase, args, cwd) {
  const started = performance.now()
  const { stdout } = await exec(process.execPath, args, { cwd, env, maxBuffer: 4 * 1024 * 1024 })
  const ms = Math.round(performance.now() - started)
  const webCache = host === "solid" ? JSON.parse(stdout).webCache : undefined
  if (host === "solid" && webCache !== (phase === "cold" ? "miss" : "hit"))
    throw new Error("The build did not exercise the recorded Site cache phase.")
  console.log(JSON.stringify({ host, phase, pages, ms, webCache }))
}

async function server(args, cwd) {
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...env, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  })
  const closed = once(child, "exit")
  children.push({ child, closed })
  const lines = createInterface({ input: child.stdout })
  for await (const line of lines) {
    const url = /http:\/\/(?:127\.0\.0\.1|localhost):\d+/.exec(line)
    if (url) return url[0]
  }
  throw new Error("The benchmark server exited before listening.")
}

try {
  for (const host of ["solid", "react", "next"]) {
    const root = join(corpus, host)
    await createProject(root, { framework: host, name: "large-native" })
    await symlink(join(checkout, "node_modules"), join(root, "node_modules"), "dir")
    await writeFile(
      join(root, "content/pages/guide/introduction.md"),
      "# Introduction\n\nInstall the package.\n\n## Install\n\n```sh\nnpm install example\n```\n",
    )
    for (let index = 0; index < pages - 2; index++) {
      const directory = join(root, "content/pages/guide", "part-" + Math.floor(index / 100))
      if (index % 100 === 0) await mkdir(directory, { recursive: true })
      await writeFile(
        join(directory, "page-" + index + ".md"),
        "# Guide " +
          index +
          "\n\nInstall and configure this component.\n\n## Configure\n\nUse this feature.\n",
      )
    }
    if (host === "solid") {
      await timed(host, "cold", [cli, "build"], root)
      await timed(host, "warm", [cli, "build"], root)
    } else {
      await timed(host, "publication", [cli, "prepare-web"], root)
      const wrapper = (await readdir(root)).includes("build.mjs")
      await timed(
        host,
        "production",
        host === "react"
          ? ["build.mjs"]
          : wrapper
            ? ["build.mjs", "--webpack"]
            : [next, "build", "--webpack"],
        root,
      )
    }
  }
  const nextRoot = join(corpus, "next")
  const nextOrigin = await server(
    [next, "start", "--port", "0", "--hostname", "127.0.0.1"],
    nextRoot,
  )
  const reactOrigin = await server(["server.mjs"], join(corpus, "react"))
  const runner = new URL("./bench-native-interaction.mjs", import.meta.url)
  const { stdout } = await exec(
    process.execPath,
    [runner.pathname, join(corpus, "solid/dist/site"), reactOrigin, nextOrigin, trials],
    { env },
  )
  console.log(stdout.trimEnd())
  const prerender = JSON.parse(
    await readFile(join(nextRoot, ".next/prerender-manifest.json"), "utf8"),
  )
  const staticPages = Object.keys(prerender.routes).filter((path) =>
    path.startsWith("/guide/"),
  ).length
  if (staticPages !== pages)
    throw new Error("Expected " + pages + " generated guide pages, got " + staticPages)
} finally {
  for (const { child, closed } of children) {
    if (child.exitCode === null) child.kill()
    await closed
  }
  await rm(corpus, { recursive: true, force: true })
}

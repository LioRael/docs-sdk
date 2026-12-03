import { execFile } from "node:child_process"
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { promisify } from "node:util"
import { gzipSync } from "node:zlib"

const exec = promisify(execFile)
const [baseline, candidate = process.cwd(), count = "1000"] = process.argv.slice(2)
const pages = Number(count)
if (!baseline || !Number.isSafeInteger(pages) || pages < 1)
  throw new Error(
    "Usage: node scripts/bench-web-hosts.mjs <baseline-checkout> [candidate-checkout] [page-count]",
  )

const directory = await mkdtemp(join(tmpdir(), "docs-build-comparison-"))
const repos = [
  ["baseline", resolve(baseline)],
  ["candidate", resolve(candidate)],
]
const rootFor = (name) => join(directory, name)
const source = (i) =>
  "# Guide " +
  i +
  "\n\nInstall and configure this feature.\n\n## Install\n\n```ts\nconfigure(true)\n```\n"

try {
  for (const [name] of repos) {
    const root = rootFor(name)
    for (let i = 0; i < pages; i++) {
      const group = join(root, "content/pages/guide/part-" + Math.floor(i / 100))
      if (i % 100 === 0) await mkdir(group, { recursive: true })
      await writeFile(join(group, "page-" + i + ".md"), source(i))
    }
    await writeFile(
      join(root, "docs.config.ts"),
      'export default { site: { navigation: { sidebar: "window" } } }\n',
    )
  }

  const runs = ["cold", "warm", "warm", "warm", "edit", "edit", "edit"]
  for (const [round, phase] of runs.entries()) {
    for (const [name, checkout] of round % 2 ? [...repos].reverse() : repos) {
      const root = rootFor(name)
      if (phase === "edit")
        await writeFile(
          join(root, "content/pages/guide/part-0/page-0.md"),
          source(0) + "\nChanged paragraph " + round + ".\n",
        )
      const start = performance.now()
      const { stdout } = await exec(
        process.execPath,
        [join(checkout, "packages/cli/dist/cli.js"), "build", "--root", root],
        { cwd: checkout },
      )
      const ms = Math.round(performance.now() - start)
      const { webCache, documents } = JSON.parse(stdout)
      if (documents !== pages || webCache !== (phase === "cold" ? "miss" : "hit"))
        throw new Error("The build did not exercise the requested phase.")
      console.log(JSON.stringify({ name, phase, round, pages, ms, webCache }))
    }
  }

  for (const [name] of repos) {
    const site = join(rootFor(name), "dist/site")
    const html = await readFile(join(site, "guide/part-0/page-0/index.html"), "utf8")
    const js = [
      ...new Set([...html.matchAll(/(?:src|href)="([^"]+\.js)"/g)].map((match) => match[1])),
    ]
    const all = (await readdir(join(site, "assets")))
      .filter((path) => path.endsWith(".js"))
      .map((path) => "/assets/" + path)
    async function size(paths) {
      const chunks = await Promise.all(paths.map((path) => readFile(join(site, path))))
      return {
        raw: chunks.reduce((total, file) => total + file.length, 0),
        gzip: chunks.reduce((total, file) => total + gzipSync(file).length, 0),
      }
    }
    console.log(
      JSON.stringify({
        name,
        initial: await size(js),
        emitted: await size(all),
        html: Buffer.byteLength(html),
      }),
    )
  }
} finally {
  await rm(directory, { recursive: true, force: true })
}

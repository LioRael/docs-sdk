/** node scripts/bench-reader-install.mjs <built checkout> core|reader */
import { execFileSync } from "node:child_process"
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { gzipSync } from "node:zlib"
const checkout = resolve(process.argv[2] ?? ".")
const name = process.argv[3] ?? "reader"
if (!["core", "reader"].includes(name)) throw Error("Choose core or reader.")
const pkg = "@docs-sdk-dev/" + name
const entry = pkg + (name === "core" ? "/document-reader" : "")
const scratch = await mkdtemp(join(tmpdir(), "reader-install-"))
const run = (cmd, args, cwd = scratch) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
async function size(dir) {
  let bytes = 0
  for (const f of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, f.name)
    if (f.isDirectory()) bytes += await size(path)
    else if (f.isFile()) bytes += (await stat(path)).size
  }
  return bytes
}
try {
  const packs = JSON.parse(
    run("npm", ["pack", "--json", "--pack-destination", scratch, "--workspace", pkg], checkout),
  )
  const packed = Array.isArray(packs) ? packs[0] : packs[pkg]
  await writeFile(join(scratch, "package.json"), '{"private":true,"type":"module"}')
  const start = performance.now()
  run("npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit", "./" + packed.filename])
  const installMs = Math.round(performance.now() - start)
  const count =
    Object.keys(JSON.parse(await readFile(join(scratch, "package-lock.json"), "utf8")).packages)
      .length - 2
  const times = Array.from({ length: 7 }, () =>
    JSON.parse(
      run(process.execPath, [
        "--input-type=module",
        "-e",
        `const start=performance.now(); await import(${JSON.stringify(entry)}); console.log(JSON.stringify([performance.now()-start,process.memoryUsage().rss]))`,
      ]),
    ),
  )
  const median = (idx) => times.map((row) => row[idx]).sort((a, b) => a - b)[3]
  await writeFile(
    join(scratch, "entry.js"),
    `export {openPinnedReader} from ${JSON.stringify(entry)}\n`,
  )
  run("bun", ["build", "--target=browser", "--minify", "entry.js", "--outfile=browser.js"])
  const browser = await readFile(join(scratch, "browser.js"))
  console.log(
    JSON.stringify({
      entry,
      node: process.version,
      revision: run("git", ["rev-parse", "HEAD"], checkout).trim(),
      installMs,
      dependencies: count,
      installedBytes: await size(join(scratch, "node_modules")),
      tarballBytes: packed.size,
      browserBytes: browser.length,
      browserGzipBytes: gzipSync(browser).length,
      freshProcessImportMedianMs: +median(0).toFixed(2),
      freshProcessMedianRssBytes: median(1),
    }),
  )
} finally {
  await rm(scratch, { recursive: true, force: true })
}

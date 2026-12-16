import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { readPublicationArtifacts } from "@docs-sdk-dev/reader"

// Snapshot the live symlink once, so a concurrent SDK build cannot mix publications.
const site = await realpath(process.argv[2] ?? "apps/playground/dist/site")
const output = resolve(process.argv[3] ?? ".vercel/output")
const fn = resolve(output, "functions/api/document.func")
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")
function filePath(directory, path) {
  if (path.includes("\\") || path.split("/").some((part) => !part || part === "." || part === ".."))
    throw new Error("Invalid published artifact path: " + path)
  return resolve(directory, path)
}
const host = { readBytes: (path) => readFile(filePath(site, path)), sha256 }
const pin = sha256(await host.readBytes("artifacts.json"))
const expectedPin = process.argv[4]
if (expectedPin !== undefined && pin !== expectedPin)
  throw new Error("Publication inventory SHA-256 differs from the expected pin.")
const contentPaths = new Set(["manifest.json", "artifacts.json"])
const routes = []
const staticRoot = resolve(output, "static")
let mount = staticRoot
await mkdir(output, { recursive: true })
await mkdir(staticRoot)
await mkdir(dirname(fn), { recursive: true })
await mkdir(fn)
for await (const { path, bytes } of readPublicationArtifacts(pin, host)) {
  if (path === "manifest.json") {
    const manifest = /** @type {import("@docs-sdk-dev/reader").Manifest} */ (
      JSON.parse(new TextDecoder().decode(bytes))
    )
    const base = manifest.basePath ?? ""
    if (base) mount = filePath(staticRoot, base.slice(1))
    for (const { from, to } of manifest.redirects ?? []) {
      const path = (base + from).replace(/\/$/, "")
      const escaped = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      routes.push({
        src: "^" + escaped + "/?$",
        status: 301,
        headers: { Location: to.startsWith("/") ? base + to : to },
      })
    }
    for (const page of manifest.documents) contentPaths.add(page.markdown)
  }
  const asset = filePath(mount, path)
  await mkdir(dirname(asset), { recursive: true })
  await writeFile(asset, bytes)
  if (contentPaths.has(path)) {
    const target = filePath(resolve(fn, "publication"), path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, bytes)
  }
}
execFileSync("bun", [
  "build",
  fileURLToPath(new URL("../src/vercel-document.ts", import.meta.url)),
  "--target=node",
  "--format=esm",
  "--outfile=" + resolve(fn, "index.mjs"),
])
await writeFile(
  resolve(fn, ".vc-config.json"),
  JSON.stringify({
    runtime: "nodejs24.x",
    handler: "index.mjs",
    launcherType: "Nodejs",
    environment: { INVENTORY_SHA256: pin },
  }),
)
await writeFile(
  resolve(output, "config.json"),
  JSON.stringify({ version: 3, routes: [...routes, { handle: "filesystem" }] }),
)

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { lstat, readFile, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"

const [command, directory, planFile] = process.argv.slice(2)
if (!["seal", "verify"].includes(command) || !directory || (command === "seal" && !planFile))
  throw new Error("Use release-artifacts.mjs seal <directory> <plan> or verify <directory>.")

const root = resolve(directory)
const path = (name) => join(root, name)
const digest = (bytes, algorithm) =>
  algorithm + "-" + createHash(algorithm).update(bytes).digest("base64")
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
const manifest = await readFile(path("packages.json"))
const records =
  /** @type {{ name: string, version: string, filename: string, bytes: number, integrity: string }[]} */ (
    JSON.parse(manifest.toString("utf8"))
  )
if (!Array.isArray(records) || !records.length) throw new Error("Missing release archive records.")
/** @type {Map<string, { path: string, integrity: string }>} */
const archives = new Map()
const filenames = new Set()
for (const pkg of records) {
  if (!/^[a-z0-9][a-z0-9._+-]*\.tgz$/i.test(pkg.filename) || filenames.has(pkg.filename))
    throw new Error("Invalid or duplicate archive filename: " + pkg.filename)
  filenames.add(pkg.filename)
  if (!(await lstat(path(pkg.filename))).isFile())
    throw new Error("Expected a regular release archive.")
  const bytes = await readFile(path(pkg.filename))
  if (bytes.length !== pkg.bytes || digest(bytes, "sha512") !== pkg.integrity)
    throw new Error("Archive integrity mismatch: " + pkg.filename)
  const release = pkg.name + "@" + pkg.version
  if (archives.has(release)) throw new Error("Duplicate release: " + release)
  archives.set(release, { path: pkg.filename, integrity: digest(bytes, "sha256") })
}

/** @typedef {{ name: string, version: string, kind: string, tarball?: { path: string, integrity: string } }} Release */
const storedPlan = await readFile(command === "seal" ? planFile : path("publish-plan.json"), "utf8")
const plan = /** @type {{ version: number, plan: Release[][] }} */ (JSON.parse(storedPlan))
if (plan.version !== 1 || !Array.isArray(plan.plan)) throw new Error("Invalid Changesets plan.")
for (const entry of plan.plan.flat()) {
  const release = entry.name + "@" + entry.version
  const archive = archives.get(release)
  if (!archive) throw new Error("Release has no verified archive: " + release)
  if (entry.kind === "tag-only") continue
  if (entry.kind !== "publish") throw new Error("Unexpected release action: " + entry.kind)
  if (command === "seal") entry.tarball = archive
  else if (entry.tarball?.path !== archive.path || entry.tarball?.integrity !== archive.integrity)
    throw new Error("Publish plan points outside the verified archive set: " + release)
}

const planBytes = command === "seal" ? JSON.stringify(plan, null, 2) + "\n" : storedPlan
const record = { commit, packages: digest(manifest, "sha256"), plan: digest(planBytes, "sha256") }
if (command === "seal") {
  await writeFile(path("publish-plan.json"), planBytes)
  await writeFile(path("verification.json"), JSON.stringify(record, null, 2) + "\n")
} else {
  const verification = /** @type {Record<string, string>} */ (
    JSON.parse(await readFile(path("verification.json"), "utf8"))
  )
  if (Object.entries(record).some(([key, value]) => verification[key] !== value))
    throw new Error("Release artifact provenance or recorded integrity does not match.")
}
console.log(`Verified ${archives.size} release archives for ${commit}.`)

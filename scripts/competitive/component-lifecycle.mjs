/** Run with node --import tsx from a built SDK checkout. Supply a local Fumadocs clone. */
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"
import { createMcpServer } from "../../packages/cli/dist/mcp.js"
import { createDevBuilder } from "../../packages/site/dist/dev-builder.js"

/**
 * @typedef {{ contract: string, entity: string, evidence: { source: string }[] }} Finding
 * @typedef {{ findings: Finding[], snapshotRevision: string }} ContextReport
 */

const upstream = "794a87cef5cef0c130a207d64fcd0c79a1fd5516"
const repo = resolve(process.argv[2])
const cli = resolve("packages/cli/dist/cli.js")
const library = (kind) =>
  execFileSync(
    "git",
    ["show", upstream + ":packages/radix-ui/src/components/toc/" + kind + ".tsx"],
    { cwd: repo, encoding: "utf8" },
  )
const project = await mkdtemp(join(tmpdir(), "docs-toc-lifecycle-"))
const roots = ["development", "clean"].map((name) => join(project, name))
const development = createDevBuilder(roots[0])
const steps = []
const write = (file, text) => Promise.all(roots.map((root) => writeFile(join(root, file), text)))
const remove = (file) => Promise.all(roots.map((root) => rm(join(root, file))))
/** @param {string} version */
const edition = (version) =>
  JSON.stringify({ name: "fumadocs-toc-adoption", version, exports: { ".": "./index.ts" } })
const aliases = (target) => JSON.stringify({ compilerOptions: { paths: { "@toc": [target] } } })
const barrel = 'export { TOCEmpty } from "@toc"\n'
const config = (
  revision,
) => `import { components, componentTemplate } from "@docs-sdk-dev/typescript"
import { extendTemplate } from "@docs-sdk-dev/core/authoring"
import { schema } from "./schema"
export default {collections: [{id:"ui", from:components({packageJson:"package.json"}), template:extendTemplate({ ...componentTemplate(), schema }, {
  id:"toc", revision:"${revision}", source:"docs.config.ts", sections:[{id:"release",build:()=>({markdown:"Manual revision ${revision}."})}]
})}]}`
const schema = (
  allow,
) => `export const schema = { "~standard": { version: 1, vendor: "fixture", validate(value) {
  return ${allow} && value.component ? { value } : { issues: [{ message: "Component schema rejected this entry." }] }
} } }`
/**
 * @param {string} label
 * @param {string[]} titles
 */
async function verify(label, titles) {
  const start = performance.now()
  const built = await development()
  assert.equal(built.event.type, "built", JSON.stringify(built.event))
  const ms = Math.round(performance.now() - start)
  const clean = roots[1]
  for (const directory of ["dist", ".docs-sdk"])
    await rm(join(clean, directory), { recursive: true, force: true })
  execFileSync(process.execPath, [cli, "build", "--root", clean], {
    stdio: ["ignore", "pipe", "pipe"],
  })
  const published = (root, file) => readFile(join(root, "dist/site", file))
  const inventories = await Promise.all(roots.map((root) => published(root, "artifacts.json")))
  assert.deepEqual(inventories[0], inventories[1], label + " inventory differs")
  const manifest = /** @type {import("@docs-sdk-dev/reader").Manifest} */ (
    JSON.parse(await published(roots[0], "manifest.json"))
  )
  assert.deepEqual(manifest.documents.map((d) => d.title).sort(), titles.toSorted(), label)
  steps.push({
    label,
    ms,
    pages: titles.length,
    collections: built.event.collections,
    rssMiB: Math.round(process.memoryUsage().rss / 1048576),
  })
  return manifest.documents
}
try {
  for (const root of roots) {
    await mkdir(join(root, "content/pages/ui"), { recursive: true })
    await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  }
  await write("package.json", edition("1.0.0"))
  await write("tsconfig.json", aliases("./default.tsx"))
  await write("schema.ts", schema(true))
  await write("docs.config.ts", config("1"))
  await write("default.tsx", library("default"))
  await write("index.ts", barrel)
  const [first] = await verify("cold public export", ["TOCEmpty"])
  const exports = { overview: { scope: first.identity.scope, id: first.identity.id } }
  const published = await publishDocumentation({
    root: roots[0],
    output: join(project, "releases"),
    exports,
  })
  assert.equal(published.software.version, "1.0.0")
  const original = await readFile(join(roots[0], "dist/site", first.markdown))
  await verify("warm unchanged", ["TOCEmpty"])
  const authored = "content/pages/ui/" + first.identity.id + ".md"
  await write(authored, "# Authored empty state\n\nInstructions for the table of contents.")
  await verify("authored takeover", ["Authored empty state"])
  await remove(authored)
  await verify("restore generated page", ["TOCEmpty"])
  assert.deepEqual(await readFile(join(roots[0], "dist/site", first.markdown)), original)
  await write("clerk.tsx", library("clerk"))
  await write("index.ts", barrel + 'export { TOCEmpty as ClerkEmpty } from "./clerk"\n')
  await verify("new module and public re-export", ["TOCEmpty", "ClerkEmpty"])
  await write(
    "clerk.tsx",
    library("clerk").replace("function TOCEmpty()", "function TOCEmpty(props: { hint?: string })"),
  )
  // Context and check report findings. The impact report is only serialized.
  /** @param {...string} args */
  const command = (...args) =>
    /** @type {ContextReport} */ (
      JSON.parse(
        execFileSync(process.execPath, [cli, ...args, "--root", roots[0]], { encoding: "utf8" }),
      )
    )
  const impact = command("impact")
  const context = command("context", "--changed")
  const finding = context.findings.find(
    (item) => item.contract === "prop-has-description" && item.entity.endsWith("#hint"),
  )
  assert.ok(finding?.evidence.some((item) => item.source === "clerk.tsx"))
  assert.ok(JSON.stringify(impact).includes(finding.entity))
  const mcp = createMcpServer({ root: roots[0], allow: ["read"] })
  assert.deepEqual(
    mcp.tools().map((tool) => tool.name),
    ["docs_context", "contracts_check"],
  )
  const response = await mcp.handle({
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "contracts_check", arguments: { changed: true } },
  })
  const checked = /** @type {ContextReport} */ (JSON.parse(response.result.content[0].text))
  assert.deepEqual(checked.findings, context.findings)
  assert.equal(checked.snapshotRevision, context.snapshotRevision)
  const changed = await verify("change component signature", ["TOCEmpty", "ClerkEmpty"])
  const clerk = changed.find((doc) => doc.title === "ClerkEmpty")
  assert.match(await readFile(join(roots[0], "dist/site", clerk.markdown), "utf8"), /hint/)
  const amended = library("clerk").replace(
    "function TOCEmpty()",
    "function TOCEmpty(props: {\n/** Hint shown when the outline has no entries. */\nhint?: string\n})",
  )
  await write("clerk.tsx", amended)
  assert.ok(
    !command("check", "--changed").findings.some(
      (item) => item.contract === finding.contract && item.entity === finding.entity,
    ),
  )
  await verify("edit the cited declaration and check again", ["TOCEmpty", "ClerkEmpty"])
  await write("tsconfig.json", aliases("./clerk.tsx"))
  await verify("change tsconfig resolution", ["TOCEmpty", "ClerkEmpty"])
  await write("index.ts", 'export { TOCEmpty as SidebarEmpty } from "@toc"\n')
  await remove("default.tsx")
  await verify("rename export and remove module", ["SidebarEmpty"])
  await write("docs.config.ts", config("2"))
  const [upgraded] = await verify("upgrade template", ["SidebarEmpty"])
  assert.match(
    await readFile(join(roots[0], "dist/site", upgraded.markdown), "utf8"),
    /Manual revision 2/,
  )
  const inventory = join(roots[0], "dist/site/artifacts.json")
  const beforeRejection = await readFile(inventory)
  await write("schema.ts", schema(false))
  const refused = await development()
  assert.equal(refused.event.type, "failed")
  assert.match(refused.event.message, /Component schema rejected/)
  assert.deepEqual(await readFile(inventory), beforeRejection)
  await rm(join(roots[1], "dist"), { recursive: true, force: true })
  await rm(join(roots[1], ".docs-sdk"), { recursive: true, force: true })
  assert.throws(
    () => execFileSync(process.execPath, [cli, "build", "--root", roots[1]], { stdio: "pipe" }),
    (error) => Buffer.concat([error.stdout, error.stderr]).includes("Component schema rejected"),
  )
  await write("schema.ts", schema(true))
  await verify("restore valid schema", ["SidebarEmpty"])
  await write("package.json", edition("2.0.0"))
  await verify("new package version", ["SidebarEmpty"])
  const next = await publishDocumentation({
    root: roots[0],
    output: join(project, "releases"),
    exports: { overview: { scope: upgraded.identity.scope, id: upgraded.identity.id } },
  })
  assert.equal(next.software.version, "2.0.0")
  assert.notEqual(next.inventoryRevision, published.inventoryRevision)
  console.log(
    JSON.stringify(
      {
        upstream,
        steps,
        rejectedSchemaPreservedInventory: true,
        publications: [published, next].map((result) => ({
          software: result.software,
          inventoryRevision: result.inventoryRevision,
        })),
      },
      null,
      2,
    ),
  )
} finally {
  await rm(project, { recursive: true, force: true })
}

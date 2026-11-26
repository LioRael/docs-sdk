import { performance } from "node:perf_hooks"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { capture, loadProject, project } from "../packages/cli/src/project.ts"
import { publish, withWeb, writeOutputs } from "../packages/cli/src/web.ts"

/**
 * Site build benchmark: copies the sample project, adds N generated Markdown guides, and times each phase of a real
 * build. It answers where build time goes before any incremental work is attempted.
 */
const sizes = process.argv.slice(2).map(Number)
if (!sizes.length || sizes.some(size => !Number.isSafeInteger(size) || size < 0 || size > 5000)) throw new Error("Use page counts from 0 to 5000.")
const checkout = process.cwd()
await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })

for (const size of sizes) {
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/bench-site-"))
  try {
    await Promise.all(["content", "site", "package.json", "bun.lock"].map(file => cp(resolve(checkout, file), resolve(root, file), { recursive: true })))
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    await mkdir(resolve(root, "content/guides/generated"), { recursive: true })
    const entries: string[] = []
    for (let index = 0; index < size; index++) {
      await writeFile(resolve(root, `content/guides/generated/page-${index}.md`), [
        `Page ${index} explains how to configure feature ${index} for a production deployment.`, "",
        "## Options", "", "| Option | Default | Description |", "| --- | --- | --- |",
        `| \`enabled\` | \`true\` | Turns feature ${index} on. |`, `| \`retries\` | \`3\` | Attempts before giving up. |`, "",
        "## Example", "", "```ts", `configure({ feature: ${index}, enabled: true })`, "```", "",
      ].join("\n"))
      // A hundred pages per navigation group, as large sites are organized, rather than one group of every page.
      entries.push(`  { scope: "generated/part-${Math.floor(index / 100)}", id: "page-${index}", title: "Feature ${index}", file: "content/guides/generated/page-${index}.md" },`)
    }
    const definition = resolve(root, "content/project.ts")
    // A large site lists only the current section in its sidebar, as it would in production.
    await writeFile(definition, (await readFile(definition, "utf8")).replace("export const pages = [", `export const pages = [\n${entries.join("\n")}`)
      .replace("export const site = {", 'export const site = { navigation: { sidebar: "section" },'))

    const phases: Record<string, number> = {}
    const time = async <T>(label: string, run: () => Promise<T>) => {
      const start = performance.now()
      const result = await run()
      phases[label] = Number((performance.now() - start).toFixed(1))
      return result
    }
    const snapshot = await time("capture", () => capture(root))
    const loaded = await time("load project", () => loadProject(root, snapshot))
    const documents = await time("compile", () => project(snapshot, loaded).compile())
    await time("vite builds + outputs (no publish)", () => withWeb(root, snapshot, documents, async web => {
      await time("render, index and write outputs", () => writeOutputs(web.output, documents, "bench", web, { snapshot, contracts: loaded.contracts, site: loaded.site }))
    }))
    phases["vite builds"] = Number((phases["vite builds + outputs (no publish)"]! - phases["render, index and write outputs"]!).toFixed(1))
    delete phases["vite builds + outputs (no publish)"]
    await time("full publish (same inputs)", () => publish(root, snapshot, documents, { contracts: loaded.contracts, site: loaded.site }))
    console.log(JSON.stringify({ pages: size, documents: documents.length, ms: phases, rssMiB: Number((process.memoryUsage().rss / 1048576).toFixed(1)) }))
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

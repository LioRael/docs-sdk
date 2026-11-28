import { cp, mkdir, readdir, writeFile } from "node:fs/promises"
import { basename, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import manifest from "../package.json" with { type: "json" }

const source = fileURLToPath(new URL("../", import.meta.url))

async function createStarter(target: string) {
  await mkdir(target, { recursive: true })
  if ((await readdir(target)).length) throw new Error("Starter destination must be empty.")

  const { docs, build, dev, check } = manifest.scripts
  const project = { ...manifest, scripts: { docs, build, dev, check } }
  await writeFile(resolve(target, "package.json"), JSON.stringify(project, null, 2) + "\n", { flag: "wx" })

  await cp(resolve(source, "starter/docs.config.ts"), resolve(target, "docs.config.ts"))
  await cp(resolve(source, "starter/content"), resolve(target, "content"), { recursive: true, force: false, errorOnExist: true })
  for (const file of [".gitignore", "LICENSE", "bun.lock", "tsconfig.json", "tsconfig.package.json", "tsconfig.packages.json",
    "packages", "site", "content/templates/components.json"]) {
    await cp(resolve(source, file), resolve(target, file), {
      recursive: true, force: false, errorOnExist: true, filter: path => !["dist", "node_modules"].includes(basename(path)),
    })
  }
  await cp(resolve(source, "starter/README.md"), resolve(target, "README.md"), { force: false, errorOnExist: true })
  // Agents working in the new project find the documentation of the installed version from here.
  await cp(resolve(source, "starter/AGENTS.md"), resolve(target, "AGENTS.md"), { force: false, errorOnExist: true })
  console.log(JSON.stringify({ directory: target }))
}

try {
  const [target, ...extra] = process.argv.slice(2)
  if (!target || extra.length) throw new Error("Usage: bun run starter <directory>")
  await createStarter(resolve(target))
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}

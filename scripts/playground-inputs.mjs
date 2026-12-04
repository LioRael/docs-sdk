// Stage the CLI declaration sources inside the Playground snapshot for provenance.
import { copyFile, mkdir, readdir } from "node:fs/promises"
const source = new URL("../packages/cli/src/", import.meta.url)
const target = new URL("../apps/playground/packages/cli/src/", import.meta.url)
await mkdir(target, { recursive: true })
const files = (await readdir(source)).filter((file) => /^operations(?:-.+)?\.ts$/.test(file))
for (const file of [...files, "commands.ts"])
  await copyFile(new URL(file, source), new URL(file, target))

import { cp, mkdir, readdir, rm } from "node:fs/promises"

const source = new URL("../../../skills/", import.meta.url)
const output = new URL("../public/.well-known/agent-skills/", import.meta.url)
await rm(output, { recursive: true, force: true })
await mkdir(output, { recursive: true })
for (const entry of await readdir(source, { withFileTypes: true })) {
  if (entry.isDirectory()) {
    await cp(new URL(entry.name + "/", source), new URL(entry.name + "/", output), {
      recursive: true,
    })
  }
}

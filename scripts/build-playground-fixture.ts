// The browser and retrieval suites use the same demo app plus a fixed, attributed search corpus.
import { cp, mkdir, rm } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import { copyPlayground, playground } from "../tests/fixtures/playground.ts"

const root = resolve(".docs-sdk/playground-tests")
// Keep the active publication available to readers throughout input refresh and atomic publication.
await Promise.all(
  ["content", "site"].map((path) => rm(resolve(root, path), { recursive: true, force: true })),
)
await mkdir(root, { recursive: true })
await copyPlayground(root)
for (const directory of ["content", "site"])
  await cp(resolve("tests/fixtures/playground-persistence", directory), resolve(root, directory), {
    recursive: true,
  })
await cp(resolve(playground, "docs.config.ts"), resolve(root, "docs.config.ts"))
console.log(JSON.stringify(await buildSite(root)))

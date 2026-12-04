import { cp } from "node:fs/promises"
import { resolve } from "node:path"

export const playground = resolve("apps/playground")

/** Reproduce the sample project under a writable root while keeping its project-relative paths. */
export async function copyPlayground(root: string) {
  await Promise.all([
    ...["content", "site", "docs.config.ts", "docs.derivations.json"].map(file => cp(resolve(playground, file), resolve(root, file), { recursive: true })),
    ...["package.json", "bun.lock", "packages/cli/src"].map(file => cp(resolve(file), resolve(root, file), { recursive: true })),
  ])
  await cp(resolve("tests/fixtures/playground-guides"), resolve(root, "content/pages/guide"), { recursive: true })
  await cp(resolve("tests/fixtures/playground-retrieval.json"), resolve(root, "content/evals/retrieval.json"))
}

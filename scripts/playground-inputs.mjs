// The playground demonstrates source-line provenance for CLI operations. Stage just its two
// upstream inputs inside the project snapshot so its normal project-relative reader can verify them.
import { copyFile, mkdir } from "node:fs/promises"
const target = new URL("../apps/playground/packages/cli/src/", import.meta.url)
await mkdir(target, { recursive: true })
for (const file of ["operations.ts", "commands.ts"])
  await copyFile(new URL("../packages/cli/src/" + file, import.meta.url), new URL(file, target))

import { readFile, writeFile } from "node:fs/promises"
import { readErrorTable } from "../packages/core/src/error-table.ts"
import cli from "../packages/cli/package.json" with { type: "json" }

// Keep the offline CLI recovery text in lockstep with the published error reference.
const source = "apps/web/content/pages/reference/diagnostics.md"
const groups = readErrorTable(await readFile(source, "utf8"), source)
const { version } = cli
const entries = Object.fromEntries(
  groups.flatMap(({ id, errors }) =>
    errors.map(({ code, anchor, recovery, example }) => [
      code,
      { recovery, example, url: "https://docs-sdk.dev/reference/errors/" + id + "/#" + anchor },
    ]),
  ),
)
await writeFile("packages/cli/dist/diagnostics.json", JSON.stringify({ version, entries }) + "\n")

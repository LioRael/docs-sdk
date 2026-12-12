import { readFileSync } from "node:fs"

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }

export function shortAgentGuide() {
  return (
    [
      `# Docs SDK agent guide (@docs-sdk-dev/cli ${version})`,
      "",
      "For manuals, run `npx skills@latest add LioRael/docs-sdk --skill product-docs`. Check installed types. Put Markdown with a title under content/. Trace sources with `docs explain TARGET`.",
      "",
      "Run `docs connect` locally. Find sections with `docs context QUERY [context-json] [--project <dir>]` or editions with `docs context --document <identity-json>`. See `docs error CODE` for fixes.",
      "Read section text with `docs read <identity-json> [section] [heading] --format markdown`. Keep JSON for revision evidence.",
      "Run `docs check --changed` after edits, `docs dev` to preview and `docs build` to publish. Add `--profile --json` for build timings. Use `docs build --isolated` and `docs eval --run <run>` for private verification.",
      "",
      "Review API changes with `docs review --against <dist-dir> --baseline-pin <sha256> --json`.",
      "",
      "Review `docs derivations --status stale --json`. After updates, run `docs derivations plan --source-review <sourceReview>` and `docs derivations confirm <review>`.",
      "",
      "Preview changes with `docs new`, `docs move`, `docs rename` or `docs fix`. Use `--apply` with the review when authorized. Run `docs typegen --project` for types and `docs skills` for Extension guidance.",
      "",
      "Read installed docs with `docs context --package <name> --export <name> --from <dir>`. Compare via `--batch <json>` or `docs upgrade-guide <name> --before <dir> --after <dir>`.",
      "",
      "Start MCP with `docs mcp --root <project>`. Use `--no-project-code` for data-only reads. `docs guide --advanced` lists all operations. Pass `--advanced` to MCP to expose them and `--allow read,write` to enable writes.",
      "",
    ]
      .join("\n")
      .trimEnd() + "\n"
  )
}

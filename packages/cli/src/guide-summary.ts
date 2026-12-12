import { readFileSync } from "node:fs"

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }

export function shortAgentGuide() {
  return (
    [
      `# Docs SDK agent guide (@docs-sdk-dev/cli ${version})`,
      "",
      "Use product-docs for product manuals. If missing, install with npx skills@latest add LioRael/docs-sdk --skill product-docs. Check the installed CLI and types. Add Markdown under content/ with a title heading. `docs explain TARGET` shows inheritance and provenance.",
      "",
      "Find published sections with `docs context QUERY [context-json]`. Get just the text with `docs read <identity-json> [section] [heading] --format markdown`. Keep JSON for revision evidence.",
      "Run `docs check --changed` after edits, `docs dev` to preview and `docs build` to publish. Add `--profile --json` for build timings. Use `docs build --isolated` and `docs eval --run <run>` for private verification.",
      "",
      "Review API changes with `docs review --against <dist-dir> --baseline-pin <sha256> --json`.",
      "",
      "Find stale editions with `docs derivations --status stale --json`. Update and check them. Use `docs derivations plan --source-review <sourceReview>` and `docs derivations confirm <review>`.",
      "",
      "Preview changes with `docs new`, `docs move`, `docs rename` or `docs fix`. Use `--apply` with the review when authorized. Run `docs typegen --project` for types and `docs skills` for Extension guidance.",
      "",
      "Read installed docs with `docs context --package <name> --export <name> --from <consumer>`. Use `--batch <json>` to compare installations.",
      "",
      "Start MCP with `docs mcp --root <project>`. Use `--no-project-code` for data-only reads. `docs guide --advanced` lists all operations. Pass `--advanced` to MCP to expose them and `--allow read,write` to enable writes.",
      "",
    ]
      .join("\n")
      .trimEnd() + "\n"
  )
}

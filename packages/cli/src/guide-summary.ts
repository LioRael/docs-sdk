import { readFileSync } from "node:fs"

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }

export function shortAgentGuide() {
  return (
    [
      `# Docs SDK agent guide (@docs-sdk-dev/cli ${version})`,
      "",
      "Use the matching installed guides in docs/index.md and skills/docs-sdk/SKILL.md. Add Markdown under content/ and use a heading for the title. Run `docs explain TARGET` for inheritance, navigation and provenance.",
      "",
      "Use `docs context QUERY [context-json]` to find published sections with source evidence. Use `docs context --document <identity-json> [context-json]` to inspect editions and inherited dimensions.",
      "Run `docs check --changed` after edits, `docs build` to publish, or `docs dev` to preview. Use `docs build --profile --json` for phase timings and cache diagnostics. For a private preview build, use `docs build --isolated` and `docs eval --run <run>`.",
      "",
      "For API changes with a retained baseline, use `docs review --against <dist-dir> --baseline-pin <sha256> --json` for documentation maintenance tasks and evidence.",
      "",
      "For derived content, run `docs derivations --status stale --json`. Compare the listed sources, update and validate the targets, review a scoped `docs derivations plan`, then pass its review to `docs derivations confirm`. Commit the acknowledgement file alongside the content.",
      "",
      "Preview reviewed changes with `docs new`, `docs move`, `docs rename` or `docs fix`. Pass the review with `--apply` when authorized. Use `docs typegen --project` for editor types and `docs skills` for enabled extension guidance.",
      "",
      "Read installed package docs with `docs context --package <name> --export <name> --from <consumer>`. Use `--batch <json>` with `from` directories and `queries` to compare installations.",
      "",
      "Start MCP with `docs mcp --root <project>`. Check runs trusted project code. For data-only reads use `--no-project-code`. Use `docs guide --advanced` for the complete registry. In MCP, use `--advanced` to expose these operations and `--allow read,write` to enable writes.",
      "",
    ]
      .join("\n")
      .trimEnd() + "\n"
  )
}

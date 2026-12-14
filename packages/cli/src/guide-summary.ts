import { readFileSync } from "node:fs"
import { guideTopicNames } from "./guide-topics.js"

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }

export function shortAgentGuide() {
  return (
    [
      `# Docs SDK agent guide (@docs-sdk-dev/cli ${version})`,
      "",
      `Choose one workflow with \`docs guide --topic <topic>\`: ${guideTopicNames}. Use \`docs guide --operation <id>\` for exact input, effects and CLI usage.`,
      "",
      "For manuals, use `npx skills@latest add LioRael/docs-sdk --skill product-docs`. Check installed types. Add titled Markdown to content/. Trace with `docs explain TARGET`.",
      "",
      "Run `docs connect`. Find sections with `docs context QUERY [context-json] [--project <dir>]` or editions with `docs context --document <identity-json>`. See `docs error CODE` for fixes.",
      "For text, use `docs read <identity-json> [section] [heading] --format markdown`. Keep JSON for revisions.",
      "After edits, run `docs check --changed`, `docs dev` to preview and `docs build` to publish. Time builds with `--profile --json`. Verify privately with `docs build --isolated` and `docs eval --run <run>`.",
      "",
      "Review API changes with `docs review --against <dist-dir> --baseline-pin <sha256> --json`.",
      "",
      "Review `docs derivations --status stale --json`. After updates, run `docs derivations plan --source-review <sourceReview>` and `docs derivations confirm <review>`.",
      "",
      "Preview changes with `docs new`, `docs move`, `docs rename` or `docs fix`. Use `--apply` with the review when authorized. Generate types with `docs typegen --project`. See `docs skills` for Extensions.",
      "",
      "Read installed docs with `docs context --package <name> --export <name> --from <dir>`. Compare via `--batch <json>` or `docs upgrade-guide <name> --before <dir> --after <dir>`.",
      "",
      "Start `docs mcp --root <project>`. Add `--no-project-code` for data-only reads, `--topic <topic>` for a focused tool set, `--advanced` for all operations or `--allow read,write` for writes. List operations with `docs guide --advanced`.",
      "",
    ]
      .join("\n")
      .trimEnd() + "\n"
  )
}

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
      "Start with Markdown and installed types. Trace generated pages with `docs explain TARGET`.",
      "",
      "Run `docs connect --adapt`. Search with `docs context QUERY`, resolve editions with `docs context --document <identity-json>`, or diagnose with `docs error CODE`.",
      "For text, use `docs read <identity-json> [section] [heading] --format markdown`. Keep JSON for revisions.",
      "After edits, run `docs check --changed`, `docs dev` or `docs studio` to preview and `docs build` to publish. Time builds with `--profile --json`. Verify privately with `docs build --isolated` and `docs eval --run <run>`.",
      "",
      "Review API changes with `docs review --against <dist-dir> --baseline-pin <sha256> --json`.",
      "",
      "Review `docs derivations --status stale --json`. After updates, run `docs derivations plan --source-review <sourceReview>` and `docs derivations confirm <review>`.",
      "",
      "Preview writes with `docs new`, `docs move` or `docs fix`. Apply only with authorization. See `docs skills` for Extensions.",
      "",
      "Use `docs context --package <name>` for installed contracts and `docs upgrade-guide` for version changes.",
      "",
      "Start `docs mcp --root <project>`. Add `--no-project-code` for data-only reads, `--topic <topic>` for a focused tool set, `--advanced` for all operations or `--allow read,write` for writes. List operations with `docs guide --advanced`.",
      "",
    ]
      .join("\n")
      .trimEnd() + "\n"
  )
}

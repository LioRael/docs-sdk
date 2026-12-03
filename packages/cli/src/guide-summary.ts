import { readFileSync } from "node:fs"

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }

export function shortAgentGuide() {
  return (
    [
      `# Docs SDK agent guide (@docs-sdk-dev/cli ${version})`,
      "",
      "Open skills/docs-sdk/SKILL.md and docs/index.md in the installed CLI package. Add pages to content/pages, activate packages with .extension.ts files, and trace generated sections to their source.",
      "",
      "Use `docs context QUERY [context-json]` to find applicable published sections and source evidence.",
      "Use `docs context --document <identity-json> [context-json]` to inspect inherited dimensions, real editions and the reason for a fallback.",
      "Use `docs check --changed` after an edit to check references, links and documentation contracts against the local publication. Run `docs build` to publish local output, or `docs dev` for live preview. While preview is active, use `docs build --isolated` and `docs eval --run <run>` to verify a private build.",
      "",
      "For installed software, use `docs context --package <name> --export <name> --from <directory>` from the consumer project. Supply the directory of the actual consumer in a workspace. To compare installations, pass `--batch <json>` with a `from` array of directories and a `queries` array of package/export or intent/providers selectors.",
      "",
      "Run `docs mcp --root <project>` for Context and Check over stdio. Check runs trusted local project code. For data-only reads, launch with `--no-project-code`.",
      "",
      "For transactional edits, publication history and pinned reads, consult `docs guide --advanced`. Expose those operations with `docs mcp --advanced`. Write operations also require `--allow read,write`.",
      "",
    ]
      .join("\n")
      .trimEnd() + "\n"
  )
}

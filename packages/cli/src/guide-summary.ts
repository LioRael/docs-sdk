import { readFileSync } from "node:fs"

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }

export function shortAgentGuide() {
  return (
    [
      `# Docs SDK agent guide (@docs-sdk-dev/cli ${version})`,
      "",
      "Start with skills/docs-sdk/SKILL.md in the installed CLI package. Read the matching task guide from docs/index.md. Edit the owning file in content/pages or trace generated sections to their source. See docs/site/authoring.md for TypeScript content, native TSX and hybrid views.",
      "",
      "Use `docs context QUERY [context-json]` to find applicable published sections and source evidence.",
      "Use `docs context --document <identity-json> [context-json]` to inspect inherited dimensions, real editions and the reason for a fallback.",
      "Use `docs check --changed` after an edit to check references, links and documentation contracts against the local publication. Run `docs build` to publish local output, or `docs dev` for live preview. While preview is active, use `docs build --isolated` and `docs eval --run <run>` to verify a private build.",
      "",
      "For installed software, use `docs context --package <name> --export <name> --from <directory>` from the consumer project. Supply the directory of the actual consumer in a workspace. To compare installations, pass `--batch <json>` with a `from` array of directories and a `queries` array of package/export or intent/providers selectors.",
      "",
      "Add pages under `content/pages`. Use typed resource files such as `.template.ts`, `.collection.ts` and `.extension.ts` under `content`. Enable an installed extension with an explicit activation file.",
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

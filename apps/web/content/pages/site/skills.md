---
dimensions: { locale: en }
description: "Publish a catalog and reference pages from standard Agent Skills, local or pinned from GitHub."
---

# Publish Agent Skills

`skillDocs()` turns standard [Agent Skills](https://agentskills.io/specification) into documentation. Each `SKILL.md` becomes a page with its name, description, install command, original instructions and source details. Each Markdown file in its `references/` directory becomes a child page, and a catalog lists every Skill. Skill files stay as written. They need no Docs SDK frontmatter or components.

Add the extension to `docs.config.ts`:

```ts
import { skillDocs } from "@docs-sdk-dev/core/presets"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  extensions: [skillDocs({ repository: "acme/handbook" })],
})
```

Run `docs build`, then open `/skills/`. With no `sources`, the extension finds every `SKILL.md` in the project. It skips `public/`, `dist/`, dependencies, hidden directories and `content/sources/`. A Skill at `skills/release-notes/SKILL.md` with `references/style.md` publishes:

| Route                                   | Content                                                               |
| --------------------------------------- | --------------------------------------------------------------------- |
| `/skills/`                              | The catalog, with each Skill's title and description                  |
| `/skills/release-notes/`                | The Skill page                                                        |
| `/skills/release-notes/style/`          | The reference page                                                    |
| `/skill-files/skills/release-notes/...` | The original `SKILL.md`, reference files and files the Skill links to |

The sidebar shows the catalog and one folder per Skill containing its references. `repository` supplies the install command, `npx skills add acme/handbook --skill release-notes`, and the repository link. Omit it and the page shows no install command for local Skills.

## Choose the Skills to publish

Each `sources` entry selects Skills with `include` and `exclude` globs over `SKILL.md` files. Give an entry a `label` to group its Skills in the catalog, and a `namespace` to place them under their own route segment.

```ts
import { skillDocs } from "@docs-sdk-dev/core/presets"

skillDocs({
  sources: [
    { include: "skills/*/SKILL.md", label: "Team skills", repository: "acme/handbook" },
    { include: "experimental/**/SKILL.md", exclude: "experimental/drafts/**", namespace: "labs" },
  ],
})
```

A Skill's route is `/<scope>/<namespace>/<name>/`. The name comes from the frontmatter, so moving the directory keeps the route. Two Skills with the same name in the same namespace stop the build with `DOCS_SKILL_CONFLICT`. Give one of the entries a `namespace` to publish both. Change the catalog route with `scope`, and its heading with `title` and `description`.

The build checks the fields that the specification requires. A missing `description`, an invalid `name` or a name that differs from the Skill's directory stops it with `DOCS_SKILL_INVALID` at the file.

## Load Skills from GitHub

Remote Skills use the same [pinned Git directories](/sdk/sources/#rebuild-git-source) as other sources. Declare the repository, a commit and the directory in `docs.sources.json`, with `providerInputs: true` so Sources can read the files:

```json title="docs.sources.json"
{
  "schemaVersion": 1,
  "sources": {
    "anthropic-skills": {
      "repository": "https://github.com/anthropics/skills",
      "ref": "c82f95bc9d46711013adb11f692bcd915f559ce0",
      "directory": "skills/mcp-builder",
      "providerInputs": true
    }
  }
}
```

Run `docs sources sync anthropic-skills` and commit the `anthropic-skills.git-lock.json` file it writes. Then select the source by name:

```ts
import { skillDocs } from "@docs-sdk-dev/core/presets"

skillDocs({
  sources: [{ include: "skills/*/SKILL.md" }, { git: "anthropic-skills", namespace: "anthropic" }],
})
```

The page shows the repository, the file at the locked commit and the commit hash, and the install command uses the GitHub repository. A build host without the files runs `docs sources restore anthropic-skills` first. Run `sync` again after changing `ref`. The [Skill example](https://github.com/LioRael/docs-sdk/tree/main/examples/skill-docs) publishes a local Skill and this upstream Skill together.

A Git Skill needs license terms before it is republished. The build accepts a `license` field in its frontmatter or a `LICENSE` or `COPYING` file in its directory, and publishes that file with the Skill. When the upstream terms are elsewhere, check that they allow redistribution and record them on the entry, such as `license: "CC-BY-4.0"`. Without any of these, the build stops with `DOCS_SKILL_LICENSE`.

## How Skill content is published

Skill files are displayed, not run. Value tokens such as `{{context.version}}`, directives and MDX syntax stay literal text, and raw HTML is removed from Web pages, as for any Markdown. The extension doesn't run scripts and ignores frontmatter fields outside the specification, such as `draft`, `access` or `template`.

Relative links are resolved within the Skill:

- A link to the Skill or one of its references opens that page, including its anchor.
- A link or image pointing at another file in the Skill directory publishes that file under `/skill-files/` and links to it. Hidden files and files over 8 MiB are not published.
- For a Git Skill on GitHub, other links open the file on GitHub at the locked commit.
- Any other link, including one that leaves the Skill directory, becomes its plain text. `docs diagnostics` reports it as `DOCS_SKILL_LINK`.

Only files inside a Skill directory can be published, so other project files stay private. Within the directory, the build publishes `SKILL.md`, the reference files, the license file and the files the Skill links to. Remove a link to keep a file unpublished.

## Change the Skill page

The default Skill page uses `skillTemplate()`. Its sections are `skill-overview`, `skill-install`, `body` (the original instructions), `skill-references` and `skill-source`. Extend it to add or reorder sections:

```ts title="docs.config.ts"
import { markdown } from "@docs-sdk-dev/core"
import { extendTemplate } from "@docs-sdk-dev/core/authoring"
import { skillDocs, skillTemplate } from "@docs-sdk-dev/core/presets"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  extensions: [
    skillDocs({
      template: extendTemplate(skillTemplate(), {
        id: "team-skill",
        source: "docs.config.ts",
        order: ["skill-overview", "support", "skill-install", "body"],
        sections: [
          {
            id: "support",
            title: "Support",
            build: ({ data }) =>
              data.kind === "skill" ? markdown(`Ask #agents about ${data.name}.`) : null,
          },
        ],
      }),
    }),
  ],
})
```

Sections left out of `order` follow the listed ones. The template receives `SkillPageData`, which holds the Skill's frontmatter fields, references, install command and source. Pass a complete template of your own to replace the page, or replace the catalog with `catalogTemplate`, starting from `skillCatalogTemplate()`.

On the Web, the References and Source sections appear beside the outline as the `references` and `source` [presentation items](/site/presentation/), and links to the repository and the original `SKILL.md` appear under the description as `links`. Published Markdown keeps both sections in place. Move or hide them in `site.theme.presentation`, or set `presentation.items` on your template, such as `{ source: { region: "article.after" }, links: false }`.

Change the install command with `install: (skill) => ...`, or hide it with `install: false`. Use `navigation: false` to place the pages in your own navigation instead of the generated sidebar.

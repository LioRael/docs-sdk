# Publishing Agent Skills

This project publishes a Skill catalog from two sources: a Skill kept in this repository and the `mcp-builder` Skill from [anthropics/skills](https://github.com/anthropics/skills), pinned to commit `c82f95bc9d46711013adb11f692bcd915f559ce0` and published under its Apache 2.0 license.

`docs.sources.json` declares the upstream directory and `anthropic-skills.git-lock.json` pins every file it contains. Restore the locked files, then build:

```sh
docs sources restore anthropic-skills
docs build
```

Run `docs sources sync anthropic-skills` after changing the declared `ref` to pin a newer commit.

The build publishes:

| Route                                    | Content                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------- |
| `/skills/`                               | The catalog, grouped by source label                                      |
| `/skills/release-notes/`                 | The local Skill with its install command, instructions and source details |
| `/skills/release-notes/style/`           | Its `references/style.md` file                                            |
| `/skills/anthropic/mcp-builder/`         | The upstream Skill under the `anthropic` namespace, linked to its commit  |
| `/skills/anthropic/mcp-builder/<guide>/` | Each Markdown file in its `reference/` directory                          |
| `/skill-files/skills/...`                | The original `SKILL.md`, reference files, license and linked Skill files  |

Skill text is displayed as written. The `{{context.version}}` and `:::example` text in the local Skill stays literal, and its script is published as a file without being run.

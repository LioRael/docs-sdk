---
dimensions: { locale: en }
description: "Install product-docs for product documentation or select a technical Skill for Site, Framework or SDK work."
---

# Install a Docs SDK Skill

Start with `product-docs` to build, review or maintain a product manual. It works on its own using project sources and version-matched Docs SDK guidance. Add a technical Skill when you need detailed setup or API guidance.

| Skill            | Use it to                                                            |
| ---------------- | -------------------------------------------------------------------- |
| `product-docs`   | Design, write, review and maintain product documentation.            |
| `docs-site`      | Build, maintain or migrate a standalone documentation site.          |
| `docs-framework` | Render documentation in your own Solid, React, Next.js or Astro app. |
| `docs-sdk`       | Compile, publish or read content in a program.                       |

## Use the installed Skill

Run the command for your task from the owning project or workspace directory. The installer lets you select the agent client and scope.

```sh
npx skills@latest add LioRael/docs-sdk --skill product-docs
npx skills@latest add LioRael/docs-sdk --skill docs-site
npx skills@latest add LioRael/docs-sdk --skill docs-framework
npx skills@latest add LioRael/docs-sdk --skill docs-sdk
```

You can pass several names after `--skill` when a workspace needs several Skills. In the current conversation, ask your agent to open the installed `SKILL.md` and apply it before continuing. Use the path printed by the installer, such as `.agents/skills/product-docs/SKILL.md`. Record the selected Skill and its scope in `AGENTS.md` so future conversations can find it.

The Git installation gives the agent its workflow. Match APIs to the package actually installed by the consuming workspace. Use the official guides, the installed declarations and the commands printed by `docs guide`. An older release may use different imports or commands. See [documentation for agents](/agent/documentation/).

## Before a project exists

Use the Agent quick start for [Site](/site/agent-quick-start/), [Framework](/framework/agent-quick-start/) or [SDK](/sdk/agent-quick-start/). Each prompt includes setup commands and names the Skill to load. For manual setup, see [Installation](/get-started/installation/).

For offline work, keep a local copy of the installed Skill directory and its references.

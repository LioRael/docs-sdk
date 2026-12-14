---
dimensions: { locale: en }
description: "Install product-docs for product documentation or select a technical Skill for Site, Framework or SDK work."
---

# Install a Docs SDK Skill

Skip installation for a simple lookup or a one-page Markdown edit. For work across a product manual, start with `product-docs`. It works on its own using project sources and version-matched Docs SDK guidance. Add a technical Skill when you need detailed setup or API guidance.

| Skill            | Use it to                                                            |
| ---------------- | -------------------------------------------------------------------- |
| `product-docs`   | Design, write, review and maintain product documentation.            |
| `docs-site`      | Build, maintain or migrate a standalone documentation site.          |
| `docs-framework` | Render documentation in your own Solid, React, Next.js or Astro app. |
| `docs-sdk`       | Compile, publish or read content in a program.                       |

## Use the installed Skill

Reuse the installed Skill if available. Otherwise run just the command for your task in the owning workspace. Choose your agent client and scope in the installer.

```sh
npx skills@latest add LioRael/docs-sdk --skill product-docs
```

```sh
npx skills@latest add LioRael/docs-sdk --skill docs-site
```

```sh
npx skills@latest add LioRael/docs-sdk --skill docs-framework
```

```sh
npx skills@latest add LioRael/docs-sdk --skill docs-sdk
```

You can pass several names after `--skill` when a workspace needs several Skills. In the current conversation, ask your agent to open the installed `SKILL.md` and apply it before continuing. Use the path printed by the installer, such as `.agents/skills/product-docs/SKILL.md`. Only add instructions to `AGENTS.md` if you want them to apply to future tasks. Keep the existing project rules.

The Git installation gives the agent its workflow. Match APIs to the package actually installed by the consuming workspace. Use the official guides, the installed declarations and the commands printed by `docs guide`. An older release may use different imports or commands. See [documentation for agents](/agent/documentation/).

## Before a project exists

Use the Agent quick start for [Site](/site/agent-quick-start/), [Framework](/framework/agent-quick-start/) or [SDK](/sdk/agent-quick-start/). Choose New project for scaffolding or Existing project to reuse your setup. For manual setup, see [Installation](/get-started/installation/).

For offline work, keep a local copy of the installed Skill directory and its references.

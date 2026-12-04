---
dimensions: { locale: en }
description: "Install the official Skill for the Docs SDK product you use and load the matching documentation."
---

# Install a Docs SDK Skill

Choose the Skill for the work you want your agent to do.

| Skill            | Use it to                                                     |
| ---------------- | ------------------------------------------------------------- |
| `docs-site`      | Build, maintain or migrate a standalone documentation site.   |
| `docs-framework` | Render documentation in your own Solid, React or Next.js app. |
| `docs-sdk`       | Compile, publish or read content in a program.                |

## Use the installed Skill

Run the command for your product from the owning project or workspace directory. The installer lets you select the agent client and scope.

```sh
npx skills@latest add LioRael/docs-sdk --skill docs-site
npx skills@latest add LioRael/docs-sdk --skill docs-framework
npx skills@latest add LioRael/docs-sdk --skill docs-sdk
```

You can pass several names after `--skill` when a workspace uses several products. In the current conversation, ask your agent to open the installed `SKILL.md` and apply it before continuing. Use the path printed by the installer, such as `.agents/skills/docs-site/SKILL.md`. Keep the product and workspace scope in `AGENTS.md` so future conversations can find it.

The Git installation gives the agent its workflow. Match APIs to the package actually installed by the consuming workspace. Read its bundled guide and declarations or use the manual shipped by the existing CLI. An older release may use different imports or commands. See [documentation for agents](/agent/documentation/).

## Before a project exists

Use the Agent quick start for [Site](/site/agent-quick-start/), [Framework](/framework/agent-quick-start/) or [SDK](/sdk/agent-quick-start/). It includes the setup commands and the instruction to load the product Skill. For manual setup, see [Installation](/get-started/installation/).

For an offline Site workspace with the CLI already installed, open the `skills/docs-site/SKILL.md` copy in the CLI package when that release ships it. If you install it into your agent manually, copy the directory with its references.

---
dimensions: { locale: en }
description: "Copy a prompt for your agent to write a backup recovery guide and verify the published Docs Site."
---

# Site agent quick start

Copy this prompt to ask your agent to write a guide for restoring a daily backup. It asks the agent to verify the published Site guide in HTML and Markdown. Replace the backup workflow with one from your project if needed.

```text
Build a Docs Site guide that explains how to restore one daily backup.
Start in the project that owns the documentation. Read its package manifest,
lockfile, scripts and instructions. Open the docs-sdk Skill shipped with its
installed @docs-sdk-dev/cli and follow the Site path. If there is no project,
inspect the release and scaffold a Site supported by that version.

Use the real recovery command and prerequisites from this codebase. Add or edit
one guide and use the existing navigation conventions. Run the project's check
and build. Open the published route, follow the recovery heading link, and read
the matching Markdown artifact. Report the route, installed version and checks.
```

For a new project, follow [Installation](/get-started/installation/). In an existing project, open the CLI's bundled `docs/index.md` next to its `skills/docs-sdk/SKILL.md`, and use [develop and preview](/site/development/) to verify the same files your deployment serves. For a protected site, include an allowed and denied request in the task.

---
dimensions: { locale: en }
description: "Load the official Docs SDK Skill from the npm package that matches your project."
---

# Install the Docs SDK Skill

The official `docs-sdk` Skill ships inside the `@docs-sdk-dev/cli` npm package. Load it from the CLI installation that owns the project's build. This keeps its instructions on the same release as the executable.

## Use the installed Skill

From the documentation workspace, identify its installed version:

```sh
npm ls @docs-sdk-dev/cli
```

Point your agent at `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md`. For hoisted dependencies, use the package location in the workspace that installed the CLI. The agent can read the Skill directly and open its references as needed.

If your client discovers Skills in `.agents/skills`, copy the directory, including any references. Run this from the directory containing both the project and its CLI installation, adjusting the source path for a hoisted install:

```sh
mkdir -p .agents/skills
cp -R node_modules/@docs-sdk-dev/cli/skills/docs-sdk .agents/skills/
```

Reload the client and ask it to identify the loaded Skill and installed CLI version. After an SDK upgrade, point it at the new package or refresh the copied directory. Preserve existing project instructions when adding a Skill pointer to `AGENTS.md`.

For a Framework integration, select your framework in the [Framework agent quick start](/framework/agent-quick-start/) before copying its task. The Skill still comes from the same installed CLI and points to the relevant adapter contract.

## Before a project exists

For a new project, read the Skill from the npm package before scaffolding. Run these commands in an empty temporary directory:

```sh
archive=$(npm pack --silent @docs-sdk-dev/cli)
tar -xzf "$archive"
cat package/skills/docs-sdk/SKILL.md
```

Continue with the matching [installation instructions](/get-started/installation/). Once installed, use the project's copy. If an older package has no Skill, use the README, bundled Markdown, CLI guide and exported types from that exact package.

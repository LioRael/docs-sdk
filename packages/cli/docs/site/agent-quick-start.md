# Site agent quick start

Choose a deployment mode and starting point. Copy the task to an agent with access to the Site project.

For example, ask your agent to write a guide for restoring a daily backup. Give it the real recovery command and have it verify the published Site guide in HTML and Markdown.

## What are you building?

Build HTML and Markdown for a static host.

## Copy the task

```text
Publish one real guide with Docs Site.

1. Run npm create docs-sdk@latest handbook, then cd handbook and npm install. Use the existing lockfile's package manager. Use the commands below as npm equivalents. Use Node.js 22.12+ and the project's package manager.
2. Run npx skills@latest add LioRael/docs-sdk --skill docs-site. Open the installed docs-site/SKILL.md in this session and follow the task reference for the installed version.
3. In the project (or owning workspace), create or update AGENTS.md. Preserve existing rules. Replace any previous docs-site block in place or append this block once:
   <!-- docs-site:start -->
   Follow the docs-site Skill and the manual for the installed release. Use docs.config.ts and content/ conventions. Run the Site check and build after changes.
   <!-- docs-site:end -->
4. Write one real guide under content/. Use the existing navigation conventions. Run npm run check and npm run build from the Site project.
5. Open the guide's route from dist/site/, follow one heading link, and read the corresponding Markdown artifact. Report the route and commands.
```

## Set up manually

Create a project with [Installation](../get-started/installation.md), then choose a [deployment mode](deploy.md).

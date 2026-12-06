# Quick Start

Choose a task and starting point to give your coding agent. Build a site, integrate an application, or read and publish documentation from code.

A standalone Docs Site uses Solid 2 by default. To select React, follow the [renderer setup](installation.md). Use the [Framework host guide](../framework/hosts.md) when your application owns the routes.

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

Create a project with [Installation](installation.md), then choose a [deployment mode](../site/deploy.md).

Install and render with [Choose a Web host](../framework/hosts.md).

Follow [Read a pinned publication](../sdk/reader.md) or [Publish documentation](../sdk/publication.md).

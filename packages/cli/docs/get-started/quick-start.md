# Quick Start

Choose **Site (static)** for a static host or **Site (SSR)** to serve the same site from Node at request time. Choose **Framework** if your application owns the route and layout, or **SDK** to read the publication from code. The published 0.3.0 starter supports static sites; Site SSR requires a distribution with the SSR build and start commands.

Select your starting point, then copy the task into a coding agent with access to your project.

## What are you building?

Publish a documentation website to a static host.

## Copy the task

```text
Publish a static documentation site with one real guide. Build it and verify its route and Markdown output.

Use a new directory. Check the available release and install only what this task requires.

Start with the official docs-sdk Skill from the matching npm CLI package. Read node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md and follow the relevant reference. If the CLI is not installed, inspect the matching @docs-sdk-dev/cli npm tarball in a temporary directory. If that release has no Skill, use its bundled docs, README and public types.

For the published 0.3.0 starter, use npm create docs-sdk@0.3.0 handbook (Node 22.12+), then run its package scripts.

Use public APIs from that version. Report the checks you ran, the files changed and how to try the result.
```

## Set up manually

Follow [Installation](installation.md) for setup, [Deploy a site](../site/deploy.md) for static hosting or Site SSR, or [Render a guide on the server](../framework/rendering.md#render-a-guide-on-the-server) for an application-owned route.

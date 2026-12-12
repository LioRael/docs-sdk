---
theme: landing-transition
dimensions: { locale: en }
template: agent-task
dimensionDefinitions:
  project: { kind: preference, contextKey: project, values: [new, existing], default: new }
  goal:
    {
      kind: preference,
      contextKey: goal,
      values: [site-static, site-ssr, framework, sdk-read, sdk-publish],
      default: site-static,
    }
description: "Choose a task for a coding agent or follow the manual installation."
---

# Quick Start

Choose a task and a starting point. Share the resulting URL or open the matching Markdown to give the instructions to your coding agent.

:::when{goal="site-static site-ssr"}
Docs Site defaults to Solid 2 in Start mode. To use React, follow [Installation](/get-started/installation/). The task installs [product-docs](/agent/skills/) to write and verify one guide.
:::

:::when{goal="framework"}
If your application owns the routes, use a [Framework host](/framework/hosts/). The task below uses SolidJS.
:::

:::when{goal="sdk-read sdk-publish"}
The [SDK](/sdk/overview/) lets your program read or produce a documentation package without a website.
:::

:::when{project="existing"}
For an existing project, point the agent to the workspace, package manager and build command you already use.
:::

To document a product, start with [`product-docs`](/agent/skills/). Choose Existing project to reuse installed tools and keep project instructions intact.

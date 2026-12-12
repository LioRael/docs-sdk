---
dimensions: { locale: en }
template: agent-task
dimensionDefinitions:
  project: { kind: preference, contextKey: project, values: [new, existing], default: new }
  site-goal:
    {
      kind: preference,
      contextKey: site-goal,
      values: [site-static, site-ssr],
      default: site-static,
    }
data: { product: site }
description: "Choose a deployment mode and starting point. Copy the task to an agent with access to the Site project."
---

# Site agent quick start

For example, ask your agent to write a guide for restoring a daily backup. Give it the real recovery command and have it verify the published Site guide in HTML and Markdown.

:::when{site-goal="site-ssr"}
For request-time rendering, deploy the [server and static files](/site/deploy/#serve-the-site-at-request-time) from the same build.
:::

:::when{project="existing"}
For an existing project, point the agent to the workspace, package manager and build command you already use.
:::

---
dimensions: { locale: en }
template: agent-task
dimensionDefinitions:
  project: { kind: preference, contextKey: project, values: [new, existing], default: new }
  sdk-goal:
    { kind: preference, contextKey: sdk-goal, values: [sdk-read, sdk-publish], default: sdk-read }
data: { product: sdk }
description: "Choose whether to read a publication or produce one. Both tasks run from your own code."
---

# SDK agent quick start

:::when{sdk-goal="sdk-read"}
To ask your agent to read the installation section for an installed dependency, give it the package export or the published inventory revision, plus the document and section to check.
:::

:::when{sdk-goal="sdk-publish"}
Give your agent one Markdown file and a stable document ID. Ask it to open the resulting publication with Reader.
:::

:::when{project="existing"}
For an existing project, point the agent to the workspace, package manager and build command you already use.
:::

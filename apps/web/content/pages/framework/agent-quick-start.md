---
dimensions: { locale: en }
template: agent-task
dimensionDefinitions:
  project: { kind: preference, contextKey: project, values: [new, existing], default: new }
data: { product: framework }
description: "Ask a coding agent to embed a help article in an existing app route and check the rendered docs in your browser."
---

# Framework agent quick start

Give the agent a real help article and the application-owned route where it should appear. The prompt asks it to render with your selected adapter and verify one heading link and a native control.

:::when{framework="solid"}
Check the [SolidJS compiler setup](/framework/vite/) before adding the adapter.
:::

:::when{integration="next"}
Use a Server Component for the article and a Client Component for interactive controls.
:::

:::when{project="existing"}
For an existing project, point the agent to the workspace, package manager and build command you already use.
:::

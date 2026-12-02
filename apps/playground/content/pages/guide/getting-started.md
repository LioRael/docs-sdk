---
description: "Build the sample site, read sections without a browser, and maintain a shared template."
---

# Getting started

## Set up with an agent

```text title="Example task"
Open the playground and check the Disclosure props in both languages.
```

## Preview an existing Markdown folder

Choose a page in the sidebar to inspect its Markdown projection.

## Start locally

```sh
bun install --frozen-lockfile
bun run dev:playground
```

## Read without a browser

Read one section without a browser by passing its document identity and section ID to the CLI.

```sh
bun run docs read '{"scope":"components","id":"disclosure","dimensions":{"locale":"en","version":"v1"}}' props --root apps/playground
```

## Maintain a shared template

The two Disclosure editions share one component template.

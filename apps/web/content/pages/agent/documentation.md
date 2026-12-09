---
dimensions: { locale: en }
description: "When to use Docs SDK: publish Markdown and MDX, embed documentation, or retrieve the published manual using the HTTP API and npm CLI."
---

# Documentation for agents

## When to use Docs SDK

Use Docs SDK to publish Markdown or MDX, embed documentation in an application, or retrieve a published page as evidence. To read the official manual, start with the [agent instructions](https://docs-sdk.dev/agent-instructions.md) and the [Docs SDK Documentation API](/developers/).

## Work on a Docs SDK project

In the consuming workspace, use [`product-docs`](/agent/skills/) for the documentation workflow and the relevant technical Skill for integration details. Resolve versions from that workspace's lockfile and installed dependencies. Open an installed `@docs-sdk-dev/<package>/docs/index.md` when available, then read the guide for the change. For Site and CLI tasks, use the official guides and run `docs guide` for the installed commands.

A Reader or Framework consumer can check its own installed docs, package exports and declaration files directly. For releases without a bundled guide, use the package's release README and declarations to confirm API names, signatures and host requirements from the website. Git-installed Skills may describe workflows added after your installed version.

## Answer a question about your product

A built site exposes `llms.txt`, Markdown and a manifest. For this documentation, open the [agent index](/llms.txt) or the [publication manifest](/manifest.json). The manifest maps document identities to routes and artifacts. Use a Markdown page for a known topic. On the Node Site server, request a public page with an Accept header of text/markdown to read its Markdown at the same URL. A static deployment can serve the emitted Markdown artifact directly. For a question spanning topics, use the project's local CLI after building:

```sh
docs context "How do I install the command line tools?"
```

Context reports matching material and evidence from the publication. For a capability distributed as a package documentation export, resolve from its actual consumer:

```sh
docs context --package my-sdk --export getting-started --from .
```

Replace `my-sdk` and `getting-started` with the installed package and its declared documentation export.

For a task tied to a framework, include the preference when querying or reading. Put language, version, and other declared choices in the same request when the task needs them.

```sh
docs context "render a guide on the server" '{"framework":"react"}'
docs read '{"scope":"framework","id":"hosts","dimensions":{"locale":"en"}}' --context '{"framework":"react"}'
```

Use the corresponding `context` property for an MCP Context request. A browser's saved choice belongs to that browser. An explicit Context lets a separate process retrieve the intended instructions.

## Bring a page to an assistant

A site whose theme composes [page actions](/site/appearance/#add-page-actions) offers **Copy page**, **Open in ChatGPT** and **Open in Claude** under each page’s title or below its table of contents. Copy page copies the selected published Markdown. The assistant links use the same artifact URL. To address an artifact directly, look up the document and its selected Context in the manifest. Use `llms.txt` to discover the publication's main entries.

## Connect an agent client

Configure an MCP client to launch the installed `docs` executable with `mcp --root /absolute/path/to/project`. Its default tools provide Context and Check. Check can evaluate trusted local project code. Read the [CLI reference](/reference/cli/) for the available modes. A deployed publication can also be served with `docs mcp --remote <site-url>` when that version supports remote reads.

## Expose Agent context from your application

Resolve the document with the same Runtime as the page. In a custom server host, call `readAgentContext(page, section)` from `@docs-sdk-dev/web/runtime` to read the published Markdown and revision. For protected content, resolve the page from the request-authorized Reader and carry the private cache headers on both successful and denied responses. The [Astro integration](/framework/hosts/astro/) includes an Agent JSON route.

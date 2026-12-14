---
dimensions: { locale: en }
description: "Find the Markdown for a page, request a specific framework or read just one heading using the CLI."
---

# Documentation for agents

## When to use Docs SDK

Use Docs SDK to publish Markdown or MDX, embed documentation in an application, or retrieve a published page as evidence. For one known task, open the matching guide directly. Use the [Documentation API](/developers/) to enumerate pages.

## Choose the shortest path

- **Known public page or local file:** read its Markdown. No Skill, CLI, or MCP setup is needed.
- **Unknown public page:** use the narrowest `llms.txt` index, then read the matching page.
- **Framework, version, or citation is uncertain:** use Context if it is already available. Read more only when the cited excerpt cannot answer the question.

## Work on a Docs SDK project

In the consuming workspace, use [`product-docs`](/agent/skills/) for the documentation workflow and the relevant technical Skill for integration details. Resolve versions from that workspace's lockfile and installed dependencies. Open an installed `@docs-sdk-dev/<package>/docs/index.md` when available, then read the guide for the change. For Site and CLI tasks, use the official guides and run `docs guide` for the installed commands.

A Reader or Framework consumer can check its own installed docs, package exports and declaration files directly. For releases without a bundled guide, use the package's release README and declarations to confirm API names, signatures and host requirements from the website. Git-installed Skills may describe workflows added after your installed version.

## Answer a question about your product

### Where can I find a page’s Markdown? [#page-markdown]

Request a known URL with `Accept: text/markdown`. This example selects Next.js. Check that the body contains `--framework next` and that the `Content-Location` response header identifies the matching variant. For static hosting, select the corresponding `contextVariants[].markdown` file in `manifest.json`.

```sh
curl -fsS -H 'Accept: text/markdown' 'https://docs-sdk.dev/framework/hosts/?ctx.framework=react&ctx.integration=next'
```

For an unknown route, search the [Site](/site/llms.txt), [Framework](/framework/llms.txt) or [SDK](/sdk/llms.txt) index first. Use the [full index](/llms.txt) for cross-topic discovery. In a built project you can query the local CLI.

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
docs context "render a guide on the server" '{"framework":"react","integration":"next"}'
docs read '{"scope":"framework","id":"hosts","dimensions":{"locale":"en"}}' body quick-start --context '{"framework":"react","integration":"next"}' --format markdown
```

The second command returns only the quick start text. Check `docs read --help` first. With npm 0.8.1 replace `--format markdown` with `--json | jq -r '.markdown'`. Keep the full JSON when citing a source and revision. Use the corresponding `context` property for an MCP Context request. A browser's saved choice belongs to that browser. An explicit Context lets a separate process retrieve the intended instructions.

## Use a focused tool contract [#focused-tools]

Use `docs guide --topic agent` to choose a workflow, then `docs guide --operation docs.context` to inspect its exact input schema and effects. Run `docs guide --help` to check which selectors your installed CLI supports.

For a narrow question, add `--compact --limit 1` to `docs context` (MCP: `view: "compact", limit: 1`). Compact retains the excerpt, citation, publication revision, truncation and fallback; its citation includes the selected Context and source paths. Omit `--compact` for detailed provenance. If nothing matches, both views keep the Context gap details.

## Bring a page to an assistant

A site whose theme composes [page actions](/site/appearance/#add-page-actions) offers **Copy page**, **Open in ChatGPT** and **Open in Claude** under each page’s title or below its table of contents. Copy page copies the selected published Markdown. The assistant links use the same artifact URL. To address an artifact directly, look up the document and its selected Context in the manifest. Use `llms.txt` to discover the publication's main entries.

## Connect an agent client

Configure an MCP client to launch the installed `docs` executable with `mcp --root /absolute/path/to/project`. Its default tools provide Context and Check. Check can evaluate trusted local project code. Read the [CLI reference](/reference/cli/) for the available modes. A deployed publication can also be served with `docs mcp --remote <site-url>` when that version supports remote reads.
If the installed `docs mcp --help` lists `--topic`, opt into `docs mcp --topic agent --no-project-code` for two read-only tools. Ask `docs_context` with a `query` and the known `context`; it returns one compact cited excerpt by default. If that is enough, stop. If it is incomplete, pass `{ citation: results[i].citation }` unchanged to `docs_read`. Set `limit: 3` when the first hit is off. The advanced and remote profiles keep their existing inputs; check the connected tool schema.

## Expose Agent context from your application

Resolve the document with the same Runtime as the page. In a custom server host, call `readAgentContext(page, section)` from `@docs-sdk-dev/web/runtime` to read the published Markdown and revision. For protected content, resolve the page from the request-authorized Reader and carry the private cache headers on both successful and denied responses. The [Astro integration](/framework/hosts/astro/) includes an Agent JSON route.

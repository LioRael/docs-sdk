---
dimensions: { locale: en }
description: "Read the installed manual or query a particular product publication."
---

# Documentation for agents

## Work on a Docs SDK project

Start in the package directory of the consuming application. Read the official Skill at `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md` and follow its task reference. For an older release without the Skill, use its own README, guide and declaration files. The CLI ships `llms.txt` with the short command guide and `docs/index.md` with links into its version's manual. Read the page that applies to the change. Resolve installed package versions from the same workspace as the application. When the website describes a newer API, check the installed package's exports and declarations.

## Answer a question about your product

A built site exposes `llms.txt`, Markdown and a manifest. The manifest maps document identities to routes and artifacts. Use a Markdown page for a known topic. On the Node Site server, request a public page with an Accept header of text/markdown to read its Markdown at the same URL. A static deployment can serve the emitted Markdown artifact directly. For a question spanning topics, use the project's local CLI after building:

```sh
docs context "How do I install the command line tools?"
```

Context reports matching material and evidence from the publication. For a capability distributed as a package documentation export, resolve from its actual consumer:

```sh
docs context --package @docs-sdk-dev/cli --export installation --from .
```

The package must declare that export. Earlier releases without a declaration still have their installed files.

## Bring a page to an assistant

A site whose theme composes [page actions](/site/appearance/#add-page-actions) offers **Copy page**, **Open in ChatGPT** and **Open in Claude** under each page’s title or below its table of contents. Copy page copies the page's published Markdown. The assistant links ask the assistant to read that Markdown from the site's address. Without them, give an assistant the page's Markdown at `/content/<route>index.md`, or `llms.txt` for the whole site.

## Connect an agent client

Configure an MCP client to launch the installed `docs` executable with `mcp --root /absolute/path/to/project`. Its default tools provide Context and Check. Check can evaluate trusted local project code. Read the [CLI reference](/reference/cli/) for the available modes. A deployed publication can also be served with `docs mcp --remote <site-url>` when that version supports remote reads.

---
description: "Read the installed manual or query a particular product publication."
---

# Documentation for agents

## Work on a Docs SDK project

Start in the package directory of the consuming application. Read the official Skill at `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md` and follow its task reference. For an older release without the Skill, use its own README, guide and declaration files. The CLI ships `llms.txt` with the short command guide and `docs/index.md` with links into its version's manual. Read the page that applies to the change. Resolve installed package versions from the same workspace as the application. When the website describes a newer API, check the installed package's exports and declarations.

## Answer a question about your product

A built site exposes `llms.txt`, Markdown and a manifest. The manifest maps document identities to routes and artifacts. Use a Markdown page for a known topic. For a question spanning topics, use the project's local CLI after building:

```sh
docs context "How do I install the command line tools?"
```

Context reports matching material and evidence from the publication. For a capability distributed as a package documentation export, resolve from its actual consumer:

```sh
docs context --package @docs-sdk-dev/cli --export installation --from .
```

The package must declare that export. Earlier releases without a declaration still have their installed files.

## Bring a page to an assistant

Every public page has page actions under its title. **Copy page** copies the page's published Markdown. **Open in ChatGPT** and **Open in Claude** start a conversation that asks the assistant to read that Markdown. The assistant fetches it from the site's address, so these two need an absolute `site.url`. Pages behind [access control](/site/access/) offer no actions, so their address never reaches an assistant. Choose the actions with `site.pageActions`, such as `["copy"]`, or turn them off with `false`. Native hosts get the same actions from `pageActions` in `@docs-sdk-dev/web/page-actions`.

## Connect an agent client

Configure an MCP client to launch the installed `docs` executable with `mcp --root /absolute/path/to/project`. Its default tools provide Context and Check. Check can evaluate trusted local project code. Read the [CLI reference](/reference/cli/) for the available modes. A deployed publication can also be served with `docs mcp --remote <site-url>` when that version supports remote reads.

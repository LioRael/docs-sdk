---
route: "/mcp/"
dimensions: { locale: en }
description: "Connect a Model Context Protocol client to the Docs SDK MCP server over stdio, or use the public HTTP API for hosted manuals."
---

# Docs SDK MCP server

The Docs SDK CLI runs a local [Model Context Protocol](https://modelcontextprotocol.io/) server over stdio. Its default tools let an agent look up documentation context and check a trusted local project.

```sh
docs mcp --root /absolute/path/to/project
```

Install [Docs SDK CLI](/reference/cli/) and use the absolute path of the installed `docs` executable in your client's configuration. See [the CLI configuration example](/reference/cli/) for the arguments and permissions.

This site does not offer a hosted public MCP server. To read the published manual without a local checkout, use the [Docs SDK Documentation API](/developers/) or [published Markdown](/llms.txt).

---
description: "Find the installed command, inspect operation schemas, and choose the appropriate validation step."
---

# Command line

This catalog describes the CLI used to build this manual. Run `docs --help` in your project for its available commands.

Run the installed `docs` executable from the project directory. A scaffolded project's package scripts invoke it with the project dependencies. Use `--root <directory>` to point a command at another project.

| Goal                                  | Command                                        |
| ------------------------------------- | ---------------------------------------------- |
| Build and watch local files           | `docs dev`                                     |
| Compile inputs and validate links     | `docs validate`                                |
| Check semantic promises               | `docs check`                                   |
| Publish a local revision              | `docs build`                                   |
| Build and run the Site SSR server     | `docs build --ssr`, then `docs start`          |
| Verify the active revision            | `docs verify`                                  |
| Query published content               | `docs context "your question"`                 |
| Explain downstream effects of an edit | `docs impact`                                  |
| Review migration candidates           | `docs migrate fumadocs content/docs --preview` |

[Open the complete command catalog](/reference/cli/commands/). It follows the installed CLI registry, including utilities and argument forms.

## Integrate with another tool

Use `docs guide` for the concise agent workflow and `docs guide --advanced` for the full catalog. `docs operations` describes the input and output schemas. `docs op <id> '<json>'` executes an operation and returns a structured envelope. For example, use `docs op docs.validate '{}'` from a project root.

`docs mcp` exposes the default tools over stdio. The advanced catalog requires `--advanced`; write operations also require explicit write permission. Keep clients on the default read-only workflow unless the task calls for source changes.

### Configure a stdio MCP client

Set the client command to the **absolute path** of the installed executable. For clients using an `mcpServers` configuration, a local manual can be registered as follows. Replace both paths with the actual installation and project directories.

```json
{
  "mcpServers": {
    "handbook": {
      "command": "/work/handbook/node_modules/.bin/docs",
      "args": ["mcp", "--root", "/work/handbook"]
    }
  }
}
```

Restart the client and list tools. Ask Context about a sentence in a page you have built, then run Check on the project. The local server may load trusted configuration. For a deployed publication, launch `docs mcp --remote https://docs.example.org/handbook/ --pin <inventory-sha256>` to serve read-only queries against the retained revision. Match the pin to the release you intend to read.

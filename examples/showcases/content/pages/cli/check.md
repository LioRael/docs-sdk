# Check a documentation project

Run these commands from this example after installing the workspace dependencies.

```sh
docs check
docs build
docs context "How do I bookmark a guide?"
```

Check the document and section of each result. The bookmark guide explains how to toggle the control with a keyboard. If the command fails, inspect the first diagnostic and fix its source file before trying again.

See the [command catalog](/cli/commands/) for the installed options. Look up `docs.context` in [operations and MCP tools](/cli/operations/) to find its permission profile.

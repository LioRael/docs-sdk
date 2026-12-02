---
description: "Run docs lsp in VS Code, Neovim or Zed for diagnostics, completion, hover and go to definition while you write pages."
---

# Editor integration

`docs lsp` is a Language Server Protocol (LSP) server for the Markdown and MDX pages under `content/pages`. Your editor starts it over stdio. It loads the project's own configuration, so it runs project code like `docs dev`.

## What the server checks

The server checks the text in the editor, before you save. It reports:

- Links to site paths that are not a page or a redirect, and `#fragments` that name no section or heading (`DOCS_LINK_BROKEN`).
- Relative file links that do not resolve to a page.
- MDX elements, imports and expressions without a text projection (`DOCS_PROJECTION_MISSING`).
- Props that a project component does not accept (`DOCS_COMPONENT_PROPS`).
- Frontmatter that is not valid YAML or does not match the project's `frontmatter` schema (`DOCS_PAGE_INVALID`).
- Contract findings for the page, such as a misspelled frontmatter field, as warnings.

Completion offers site routes after `](/`, section and heading anchors after `#`, component names after `<`, the declared props inside a component tag, and entity IDs in the `references` list of the frontmatter. Hover shows a linked page's title and description, a component's props, and an entity's type and source. Go to definition opens the linked page at its heading, or the component's declaration in `docs.config.ts` and its web module.

The server compiles the saved project once and skips the site build. It then compiles only the page you are editing, against that result. Saving a file, or a change your editor reports from disk, refreshes the project. Contract checks run on every change while they stay fast. On a large site they run when you open or save a page.

## Configure your editor

Point the editor at the `docs` binary installed with the project. If you omit `--root`, the server uses the editor's workspace folder.

### VS Code

VS Code needs an extension to start an LSP server. Install a generic LSP extension from the Marketplace. Set its command to `node_modules/.bin/docs` with the argument `lsp`, for Markdown and MDX files.

### Neovim

Neovim 0.11 and later starts the server with its built-in LSP support:

```lua title="init.lua"
vim.lsp.config("docs_sdk", {
  cmd = { "node_modules/.bin/docs", "lsp" },
  filetypes = { "markdown", "mdx" },
  root_markers = { "docs.config.ts" },
})
vim.lsp.enable("docs_sdk")
```

Neovim does not detect `.mdx` files by default. Add `vim.filetype.add({ extension = { mdx = "mdx" } })` to open MDX pages with the server.

### Zed

Zed runs LSP servers that an extension registers. Write a small extension whose `language_server_command` returns the project's `node_modules/.bin/docs` with the argument `lsp`, and register it for Markdown. Then enable it in the project settings:

```json title=".zed/settings.json"
{
  "languages": {
    "Markdown": { "language_servers": ["docs-sdk", "..."] }
  }
}
```


## Verify changes alongside a live preview

Keep `docs dev` running while another process runs `docs check` and `docs build --isolated`. The isolated build reads the same source snapshot and uses its own publication pointer, history and persistent caches. Its output includes a run ID, an inventory digest and a project-relative output directory. Use `docs eval --run <run-id>` to evaluate that build while you continue editing. Add `--expected-snapshot <sha256>` to the build to require a reviewed source revision.

You can remove the run's `.docs-sdk/isolated-…` directory when verification is complete. Interrupting the process can leave a private run directory. The development server and ordinary `docs build` continue to use `dist/site`.

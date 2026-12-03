---
dimensions: { locale: en }
description: "Choose the first change and its verification for four recurring tasks."
---

# Common workflows

**Create a site.** Scaffold into an empty directory, install its declared dependencies and replace one starter page with a real guide. Choose the delivery mode with the reader's host in mind. Build and open the guide on a static host, or use the built-in Site SSR server when the installed CLI supports it. [Installation](/get-started/installation/)

**Maintain a page.** Find the authored file, or follow the source on a generated section. Edit the owning source and check changed documents. If a route moves, build and verify the new page. Add a redirect when readers still need the old address. [Authoring](/site/authoring/)

**Migrate a manual.** Generate a migration plan, review its diagnostics and compare the proposed routes against the existing site. Resolve unsupported MDX explicitly before switching traffic. [Migration](/reference/migration/)

**Extend a publication.** Identify the consumer first. A custom rendering can use the existing semantic content. Introduce a source or extension when the project needs a new input or content contract. [Extensions](/framework/extensions/)

## Review changes to content

Run these commands from the documentation project. A terminal can confirm one reviewed write interactively. Scripts receive JSON and explicitly apply the review hash.

```sh
docs new guide/install
docs explain /guide/install/
docs move guide/install get-started/install
docs rename context old-key new-key
docs fix content/guide/index.md
```

Use `--apply <review>` on the original command after examining its preview. Preview does not edit authored sources. A later source change invalidates the review. A move preserves document identity where the compiler can prove it. Pass `--redirect` only when an existing public route should keep working. Use `docs rename undo <review>` to restore a refactor when its affected files still match the applied bytes. Fix proposes exact links that target a redirect. It preserves query parameters and verifies fragments against the destination page. It reports other diagnostics so they can be reviewed at their source.

Generate optional project declarations for the editor.

```sh
docs typegen --project > docs-project.d.ts
```

The project declaration is produced from source without publishing. It lists document and section IDs, registered resources, contexts, dimensions, component props and semantic entities. Use `docs lsp` in an editor for language-server diagnostics, completion, navigation and supported semantic renames.

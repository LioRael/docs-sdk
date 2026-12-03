---
description: "Choose a prose, structured or native authoring format for a page."
---

# Content syntax

Use `.md` for prose, headings, lists, code fences, links and images. Use frontmatter above the title for metadata such as `id`, `title`, `description` or `order`. The first heading names the page when `title` is absent.

## MDX

Semantic MDX accepts literal content that the compiler can project for each reader. Built-ins include callouts, steps, tabs, code groups, cards, accordions, file trees, installation commands, changelogs and media with transcripts. Give code-group entries distinct labels and tabs stable values when binding them to context.

For a project-specific tag, register `defineComponent` in `docs.config.ts`. Supply a Markdown representation for terminals, search and agents. Add a web module when it needs an interactive presentation. Imported components or arbitrary executable MDX need an explicit migration or projection.

## Native JSON

Name a structured page `*.doc.json`. Stable block IDs allow an editor to review and update a specific block. This complete document can be saved as `content/pages/handbook/retention.doc.json`.

```json
{
  "schemaVersion": 2,
  "kind": "document",
  "title": "Backup retention",
  "blocks": [
    {
      "blockId": "policy",
      "type": "markdown",
      "value": "Keep a daily backup for seven days."
    }
  ]
}
```

Choose JSON when an editor, generator or integration needs to address individual blocks. An author writing the same sentence by hand can use a Markdown file. For referring to a document or semantic fact across outputs, see [document identity](/sdk/identity/).

## TypeScript and TSX

Use the framework-independent Content API from `@docs-sdk-dev/core/content` to build headings, paragraphs, code blocks, references and registered content types. A content module can default-export semantic content. A native TSX page can also export a semantic `body` or a Markdown projection. See [Write a page](/site/authoring/) for file discovery, layouts and examples.

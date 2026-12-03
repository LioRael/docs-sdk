# Content syntax

| File        | Use it for                                                      |
| ----------- | --------------------------------------------------------------- |
| `.md`       | Prose, code samples, links and images                           |
| `.mdx`      | Prose with semantic components such as callouts, tabs and steps |
| `.doc.json` | Structured content for an editor, generator or integration      |
| `.ts`       | Type-safe semantic content shared across hosts                  |
| `.tsx`      | A native page, a semantic module or both                        |

Save a page under `content/pages`. For example, `content/pages/guide/retries.ts` becomes `/guide/retries/`. Store helpers under an underscore-prefixed directory such as `content/pages/guide/_components/`.

## Markdown

Use frontmatter above the title for metadata such as `id`, `title`, `description` or `order`. The first heading names the page when `title` is absent.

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

Choose JSON when an editor, generator or integration needs to address individual blocks. An author writing the same sentence by hand can use a Markdown file. For referring to a document or semantic fact across outputs, see [document identity](../sdk/identity.md).

## TypeScript and TSX

### Semantic TypeScript

Default-export a Content API block, an array of blocks or a group. A semantic `.ts` or `.tsx` file works across Solid, React and Next.js. This complete example is a page at `content/pages/guide/retries.ts`.

```ts
import { content } from "@docs-sdk-dev/core/content"

export const meta = { title: "Retry a request" }

export default content.group([
  content.heading("Configure retries"),
  content.paragraph("Start with three retries."),
])
```

Use a scoped builder for [registered content types](../framework/extensions.md).

### Native and hybrid TSX

Default-export a native component. Export `body` for the canonical content that powers Markdown, Search, Outline, Reader and Agent tools. The view places that content alongside its own UI. Save one of these examples as `content/pages/guide/retries.tsx`.

* **Solid**

  ```tsx
  import { createSignal } from "solid-js"
  import { content } from "@docs-sdk-dev/core/content"
  import { Content } from "@docs-sdk-dev/solid"

  export const meta = { title: "Retry a request" }
  export const body = content.group([
    content.heading("Configure retries"),
    content.paragraph("Start with three retries."),
  ])
  export const interactive = true

  export default function RetryPage() {
    const [limit, setLimit] = createSignal(3)
    return (
      <div>
        <Content content={body} />
        <button type="button" onClick={() => setLimit(limit() + 1)}>
          Retry limit: {limit()}
        </button>
      </div>
    )
  }
  ```

  Use `interactive = true` to activate a Solid Site view with browser state or event handlers.

* **React**

  ```tsx
  import { useState } from "react"
  import { content } from "@docs-sdk-dev/core/content"
  import type { NativePageProps } from "@docs-sdk-dev/react"

  export const meta = { title: "Retry a request" }
  export const body = content.group([
    content.heading("Configure retries"),
    content.paragraph("Start with three retries."),
  ])
  export const interactive = true

  export default function RetryPage({ children }: NativePageProps) {
    const [limit, setLimit] = useState(3)
    return (
      <div>
        {children}
        <button type="button" onClick={() => setLimit(limit + 1)}>
          Retry limit: {limit}
        </button>
      </div>
    )
  }
  ```

  The standalone React starter hydrates this view because it exports `interactive = true`. The host passes the compiled `body` as `children`.

* **Next.js**

  ```tsx
  import { content } from "@docs-sdk-dev/core/content"
  import type { NativePageProps } from "@docs-sdk-dev/react"

  export const meta = { title: "Retry a request" }
  export const body = content.group([
    content.heading("Configure retries"),
    content.paragraph("Start with three retries."),
  ])

  export default function RetryPage({ children }: NativePageProps) {
    return (
      <div>
        {children}
        <aside>Check your service's retry policy before raising the limit.</aside>
      </div>
    )
  }
  ```

  Keep the page as a Server Component. For browser state or event handlers, import a separate component with the `"use client"` directive. The App Router controls rendering and activation.

Keep the compiled body visible and its heading order intact. If the page is entirely native, export `projection.markdown` to describe it in portable outputs. See [Write a page](../site/authoring.md) for layouts and existing documents with a custom view, or [Choose a Web host](../framework/hosts.md) for host setup.

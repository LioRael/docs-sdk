# Document parts

`@docs-sdk-dev/solid/document` uses a Reader-backed scope provided with `DocsProvider`. The React server entry `@docs-sdk-dev/react/document` accepts compiled document data. The React client entry `@docs-sdk-dev/react/document/client` binds an identity to a runtime. In Next.js, use the server entry for an App Router page composed from its compiled publication.

| Part                      | Use                                                                                                |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `Document.Root`           | Establish article scope. In a bound host pass an identity and optional anchor prefix and fallback. |
| `Title` and `Description` | Render the title at a host-appropriate heading level and display an available description.         |
| `Content` and `Section`   | Render canonical content or read a section by its stable ID.                                       |
| `Metadata`                | Present metadata using a custom value renderer when the defaults are unsuitable.                   |
| `Source`                  | Inspect document or section provenance to find its source.                                         |
| `LastUpdated`             | Present an available update date.                                                                  |
| `EditLink`                | Use the host's URL mapping to choose where an author can edit.                                     |
| `Outline`                 | Render the chosen heading or section outline with a labelled navigation landmark.                  |

## Use a Server Component

```tsx react
import { Document } from "@docs-sdk-dev/react/document"
import type { Document as CompiledDocument } from "@docs-sdk-dev/core"

export function CustomArticle({ document }: { document: CompiledDocument }) {
  return <Document.Root>
    <Document.Title document={document} />
    <Document.Description document={document} />
    <Document.Content document={document} />
  </Document.Root>
}
```

Get the compiled document from the trusted server publication. The static parts consume the explicit document prop. A client-bound document can update after routing and offers resolution states. Keep the server loader in the server module.

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

For a custom content renderer, retain the fragment IDs from the published artifact. If embedding a second fragment of the same document, use an instance-specific anchor prefix. The original published route and identity continue to address the canonical output.

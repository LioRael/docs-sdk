# Document parts

Pass the current document identity to `@docs-sdk-dev/solid/document` under a publication runtime supplied by `DocsProvider`.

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

## Render the document

```tsx
import { Document } from "@docs-sdk-dev/solid/document"
import type { Identity } from "@docs-sdk-dev/reader"

export function CustomArticle({ identity }: { identity: Identity }) {
  return (
    <Document.Root identity={identity}>
      <Document.Title />
      <Document.Description />
      <Document.Content />
    </Document.Root>
  )
}
```

Resolve the document through a trusted publication. Keep the loader in the server module.

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

For a custom content renderer, retain the fragment IDs from the published artifact. If embedding a second fragment of the same document, use an instance-specific anchor prefix. The original published route and identity continue to address the canonical output.

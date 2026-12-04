# Document surfaces

Use a surface to place a document in your application. The document's identity and edition are the same whether it appears in a page, panel or dialog.

## Use a ready-made surface




```tsx
import { DocsProvider, type DocsRuntime } from "@docs-sdk-dev/solid"
import { DocsEmbed, DocsPage } from "@docs-sdk-dev/solid/experience"

export function Help({ runtime }: { runtime: DocsRuntime }) {
  return (
    <DocsProvider runtime={runtime}>
      <DocsPage identity={{ scope: "guide", id: "setup" }} />
      <DocsEmbed identity={{ scope: "api", id: "auth" }} section="api-key" />
    </DocsProvider>
  )
}
```
































| Surface      | Placement                                                                                       |
| ------------ | ----------------------------------------------------------------------------------------------- |
| `DocsPage`   | A route owned by your application. Compose the theme, document, navigation, outline and search. |
| `DocsPanel`  | A side panel in an existing application layout.                                                 |
| `DocsDialog` | A dialog opened by your trigger. Supply the dialog title.                                       |
| `DocsEmbed`  | An inline document or a single section.                                                         |

Panel, dialog and inline navigation stay within the instance by default. Supply a runtime router to let the application handle document routes, or return `true` from `onNavigate` for a specific transition. Embedded instances generate separate anchor prefixes. A full page uses the document’s canonical fragments. When supplying `anchorPrefix` explicitly, make it unique in the surrounding page.

A runtime with compiled documents supplies semantic HTML. With a portable Reader, the surface reads Markdown and retains heading targets. Pass `content.registry` to activate registered interactive components. For the default page layout, import the framework’s `ui-sdk-layout.css` stylesheet. A custom theme can supply an `EmbeddedLayout`.

`reading` enables progress and a host-supplied preference control. Pass `persistence` for preferences shared by policy. Embedded Context URL synchronization is opt-in via `urlSync`.

## Compose parts or use behaviors

Use the [document parts](https://docs-sdk.dev/framework/content-primitives/) and [custom layout](https://docs-sdk.dev/framework/custom-layout/) when your application owns the order of title, description, content and outline. Load the same resolved document through the [application or runtime](application.md) for fully custom components. Use the [headless behaviors](https://docs-sdk.dev/framework/behaviors/) for search, navigation and reading controls.

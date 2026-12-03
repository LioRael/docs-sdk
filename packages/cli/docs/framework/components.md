# Components

Choose a component according to the reader's task. Use the [full component catalog](components/catalog.md) to browse every entry or start with the groups below.

| If the reader needs to…                   | Start here                                                                                                                                                                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Read steps, scan data or inspect a layout | [Callout](components/content/callout.md), [Table](components/content/table.md), [File List](components/content/file-list.md)                                                                                      |
| Copy or compare source                    | [Code Block](components/code/code-block.md), [Code Group](components/code/code-group.md), [Package Install](components/code/package-install.md)                                                                   |
| Open a section or switch instructions     | [Tabs](components/disclosure/tabs.md), [Accordion](components/disclosure/accordion.md), [File Tree](components/disclosure/file-tree.md)                                                                           |
| Inspect a source or endpoint              | [Reference Preview](components/references/reference-preview.md), [API Request](components/references/api-request.md)                                                                                                       |
| Move around the guide or publication      | [Outline](components/navigation/outline.md), [Navigation Tree](components/navigation/navigation-tree.md), [Dimension Picker](components/navigation/dimension-picker.md)                                           |
| Track progress or record feedback         | [Reading Progress](components/reading/reading-progress.md), [Feedback](components/reading/feedback.md), [Appearance](components/reading/appearance.md)                                                            |
| Run an example or edit its input          | [Playground](components/examples/playground.md), [Variant Playground](components/examples/variant-playground.md), [Resource Preview](components/examples/resource-preview.md)                                     |
| Embed an article or find a section        | [Document](components/document/document.md), [Document Content](components/document/document-content.md), [Search](components/document/search.md), [Agent Actions](components/document/agent-actions.md) |

## Try a component

The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.

Reader and Author select different documentation instructions. The status shows the selected value.

## Import components for your host

* **Solid**

  Use the pinned source workspace or pack its Solid and Web packages for a separate consumer. Solid 2 and `@solidjs/web` provide the matching renderer. With that distribution, import the feature from its public subpath, such as `@docs-sdk-dev/solid/content/code-block` or `@docs-sdk-dev/solid/search`. For published 0.3.0 runtime entry points, use the compatibility guide.

* **React**

  Use the pinned React workspace packages or their locally built tarballs with the matching React 19 and `react-dom` versions. Import static content from `@docs-sdk-dev/react/content` and interactive content from `@docs-sdk-dev/react/content/client`. Run `bun run test:framework-pack` in the source checkout to verify a fresh packed consumer.

* **Next.js**

  Use the pinned workspace or packed Next and React adapters. Import components from the React entries. The Next adapter integrates publication loading, routing and metadata with App Router. Keep publication opening and routing on the server, and define interactive parts and event handlers in a Client Component.

Use the server and framework versions listed in [package compatibility](../reference/compatibility.md). Compose the [headless parts](primitives.md) or [behaviors](behaviors.md) when your app needs to own a surface.

## Compose and style a component

Read the part list before styling. Parts with an explicit UI SDK binding expose the same state attributes and accessible hooks as their underlying control. Parts implemented as HTML use standard element attributes. Scope CSS to the root class or documented part selectors when several examples run on one page, and test label, focus and state changes on the rendered control.

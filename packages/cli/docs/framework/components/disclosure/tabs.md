# Tabs

## Interactive preview

Reader and Author select different documentation instructions. The status shows the selected value.

## Usage and source code

| Host     | Import                                |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/choices` |
| React 19 | `@docs-sdk-dev/react/content/client`  |

* **Solid**

  ```tsx
  import { ContentTabs } from "@docs-sdk-dev/solid/content/choices"

  export function Instructions() {
    return <ContentTabs.Root defaultValue="reader" activation="manual">
      <ContentTabs.List aria-label="Documentation role">
        <ContentTabs.Trigger value="reader">Reader</ContentTabs.Trigger>
        <ContentTabs.Trigger value="author">Author</ContentTabs.Trigger>
      </ContentTabs.List>
      <ContentTabs.Panel value="reader">Browse the published guide.</ContentTabs.Panel>
      <ContentTabs.Panel value="author">Edit a source page and rebuild.</ContentTabs.Panel>
    </ContentTabs.Root>
  }
  ```

* **React**

  Import `ContentTabs` from `@docs-sdk-dev/react/content/client`. The same parts compose in the same order. With React state, pass `value={value}` where the Solid version would call its signal.

* **Next.js**

  Use the React entry from a Client Component and initialize it from a serializable default value. Use authored Context tabs if the publisher already owns the framework preference.

## Anatomy

`ContentTabs.Root` owns selection. `List` groups the `Trigger` parts and their labels. A `Panel` shares its trigger's `value`. Use `createContentTabsBehavior` for an external controller.

## State, styling and accessibility

Set `defaultValue` for initial selection, or `value` with `onValueChange(value, details)` for controlled selection. Arrow keys move focus, and in manual activation Enter or Space selects. Give the tab list an accessible name and keep the selected tab visibly distinct via its state attributes.

## Rendering and projection

Authored `<Tabs context="framework">` binds all permitted controls to the reading preference. The renderer keeps portable panels available before its enhancement and can reveal a panel that contains the requested article anchor. Native parts follow UI SDK's mounting and activation options. Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module.

## API reference

[React interactive content declarations](../../../reference/api/react-content-client.md). [Choice behavior](../../behaviors/content.md#createchoicebehavior).

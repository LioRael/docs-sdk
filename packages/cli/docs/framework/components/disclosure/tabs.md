# Tabs

## Interactive preview

Reader and Author select different documentation instructions. The status shows the selected value.

## Usage and source code

```tsx
import { ContentTabs } from "@docs-sdk-dev/solid/content/choices"

export function Instructions() {
  return (
    <ContentTabs.Root defaultValue="reader" activation="manual">
      <ContentTabs.List aria-label="Documentation role">
        <ContentTabs.Trigger value="reader">Reader</ContentTabs.Trigger>
        <ContentTabs.Trigger value="author">Author</ContentTabs.Trigger>
      </ContentTabs.List>
      <ContentTabs.Panel value="reader">Browse the published guide.</ContentTabs.Panel>
      <ContentTabs.Panel value="author">Edit a source page and rebuild.</ContentTabs.Panel>
    </ContentTabs.Root>
  )
}
```

## Anatomy

`ContentTabs.Root` owns selection. `List` groups the `Trigger` parts and their labels. A `Panel` shares its trigger's `value`. Use `createContentTabsBehavior` for an external controller.

## State, styling and accessibility

Set `defaultValue` for initial selection, or `value` with `onValueChange(value, details)` for controlled selection. Arrow keys move focus, and in manual activation Enter or Space selects. Give the tab list an accessible name and keep the selected tab visibly distinct via its state attributes.

## Rendering and projection

Authored `<Tabs context="role">` binds all permitted controls to the reading preference. The renderer keeps portable panels available before its enhancement and can reveal a panel that contains the requested article anchor. Native parts follow UI SDK's mounting and activation options.

## API reference

[`@docs-sdk-dev/solid/content/choices`](../../../reference/api/solid-content-choices.md)

[Choice behavior](../../behaviors/content.md#createchoicebehavior).

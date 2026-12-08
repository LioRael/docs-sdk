---
dimensions: { locale: en }
description: "Compose semantic outlines, reading preferences, progress, and feedback in Solid or React."
outline: reading
---

# Outline, reading and feedback

Use plain links for the outline and a client binding to highlight the active location and follow nested scroll containers.

When you already have a successful `runtime.resolvePage(...)` result, pass it as the `page` prop to the Solid or React client `Document.Root`. The Content, navigation and outline parts then use the same edition and effective preferences. To open an exact edition directly, pass its `identity` instead.

## Select an outline view

```ts
import { defineOutline, outlineTree, type Identity, type createReader } from "@docs-sdk-dev/reader"

export function documentationOutline(reader: ReturnType<typeof createReader>, identity: Identity) {
  const view = defineOutline({
    mode: "full",
    include: ["section", "heading", "api-endpoint"],
    depth: [2, 6],
  })
  return outlineTree(reader.outline(identity, view) ?? [])
}
```

The full view includes every semantic entry. The compact view keeps each section's shallowest headings and the main semantic entries. Use `include`, `exclude` and the inclusive `depth` range to choose entries. Each retained entry keeps its anchor and moves under its nearest retained ancestor. Use `groupBy: "kind"` or `groupBy: "section"` to label groups, and `sort: "title"` to sort siblings. With an in-memory view, supply `filter`, `group` and `compare` callbacks to apply custom rules. `reader.read(identity, entry.section, entry.anchor)` reads the associated Markdown.

## Set an outline for a page or folder

To reuse a policy, save it as `content/outlines/api-topics.outline.ts`. The filename provides the name.

```ts
import { defineOutline } from "@docs-sdk-dev/reader"

export default defineOutline({
  include: ["api-endpoint", "api-parameter", "api-response"],
  groupBy: "kind",
})
```

Set `outline: api-topics` in a page's frontmatter or `defaults.outline` in its directory metadata. A page or nearer directory can replace the policy with a named view or inline options. Set `outline: null` to restore the host default. A project can set a fallback in `site.outline`. `compact` and `full` work anywhere a name is accepted. Published named views use serializable options, so Reader consumers can select them by name without loading the project's executable modules.

Call `reader.outline(identity, "api-topics")` to select the same named policy explicitly. Run `docs explain /framework/reading` to see which definition this page selected and where the selection came from.

## Compose a custom outline

Inside a Reader-bound `Document.Root`, use `<Document.Outline />` for the current page's outline. Pass `view="full"` or another view name to render a second outline using the same anchors. The bound outline renders groups and nested lists when selected by the view. Use the primitives to change the markup or compose a custom indicator.

<ContextContent>
<When framework="solid">

```tsx
import { For } from "solid-js"
import { Outline } from "@docs-sdk-dev/solid/outline"

export function DocumentOutline({
  entries,
}: {
  entries: readonly { anchor: string; text: string; level: number }[]
}) {
  return (
    <Outline.Root aria-label="On this page">
      <Outline.List>
        <For each={entries}>
          {(entry) => (
            <Outline.Item>
              <Outline.Label entry={entry} />
            </Outline.Item>
          )}
        </For>
      </Outline.List>
    </Outline.Root>
  )
}
```

</When>
<When framework="react next">

```tsx react
import { Outline } from "@docs-sdk-dev/react/outline"

export function DocumentOutline({
  entries,
}: {
  entries: readonly { anchor: string; text: string; level: number }[]
}) {
  return (
    <Outline.Root aria-label="On this page">
      <Outline.List>
        {entries.map((entry) => (
          <Outline.Item key={entry.anchor}>
            <Outline.Label entry={entry} />
          </Outline.Item>
        ))}
      </Outline.List>
    </Outline.Root>
  )
}
```

</When>
</ContextContent>

`DocsPage` and the Runtime-bound `Document.Root` attach outline tracking to their document surface. In a custom host, mark the container `data-docs-page` and add `<ScrollSpy />` inside it. Mark a nested scrolling pane `data-docs-scroll-root` or pass it explicitly. Use `useOutline` in React or `createOutlineBinding` in Solid when composing a custom active indicator. Each surface tracks its links independently. When rendering the same document twice, pass a distinct `anchorPrefix` to each Reader-bound `Document.Root`. The built-in Outline, Content and Section parts use instance-local DOM IDs. The Reader and search continue to use the original anchors. For React and Next.js server parts, pass the same `anchorPrefix` to `Document.Outline` and `Document.Content` along with the resolved `reader` state. Custom renderers can use `documentAnchorId` from `@docs-sdk-dev/web/document` to match the built-in parts.

The default portable Content renders escaped text and uses publication offsets to place targets. For a custom Markdown renderer, mount the published heading and semantic block IDs in the rendered document. Use distinct DOM IDs for every target in a page so direct links work without JavaScript.

## Add reading controls

`Reading.Progress` measures the nearest document article and its scroll pane. Pass a numerical `value` for a controlled progress indicator or `null` for indeterminate progress. `Reading.Mode` uses the `mode` preference, and `Reading.Preference` accepts another preference name. A host supplies the values, current choice, allowed actions and persistence through `createReadingPreferences`.

Solid and React `DocsPage`, `DocsEmbed`, `DocsPanel`, and `DocsDialog` give their theme the current document's reading controls. Call `dimensionControls("article.actions", "density")` in a layout or slot. Controls follow the reading conditions and omit choices that are outside the document's scope. Pass `lockedContext` to lock a value. Each document instance keeps its own selections.

<ContextContent>
<When framework="solid">

```tsx
import { createReadingPreferences, Reading } from "@docs-sdk-dev/solid/reading"

export function ReadingControls({
  preferences,
}: {
  preferences: ReturnType<typeof createReadingPreferences>
}) {
  return (
    <>
      <Reading.Progress label="Reading progress" />
      <Reading.Mode behavior={preferences} label="Display mode" />
    </>
  )
}
```

</When>
<When framework="react next">

```tsx react
"use client"

import { createReadingPreferences, Reading } from "@docs-sdk-dev/react/reading"

export function ReadingControls({
  preferences,
}: {
  preferences: ReturnType<typeof createReadingPreferences>
}) {
  return (
    <>
      <Reading.Progress label="Reading progress" />
      <Reading.Mode behavior={preferences} label="Display mode" />
    </>
  )
}
```

</When>
</ContextContent>

## Send feedback through the host

Create feedback state per document view with `createFeedbackBehavior({ allowed, submit })` from `@docs-sdk-dev/react/feedback` or `@docs-sdk-dev/solid/feedback`. Place `Feedback.Trigger` and `Feedback.Status` inside `Feedback.Root`. The behavior checks the host policy when a choice is submitted and prevents concurrent submissions. The status region receives `idle`, `pending`, `sent` or `error` for localized rendering. The host owns authorization and storage on the submission endpoint. In Next.js, instantiate this behavior in a Client Component and keep private credentials behind the application's server boundary.

## Contribute semantic anchors from an extension

An extension content type may return one entry or several from its `outline(data)` callback. Set `block` to the zero-based index of a structured block in its portable projection. A heading retains the compiler's heading anchor. A non-heading block may declare an explicit anchor and outline level and defaults to level 3. Use a namespaced `kind` to make different contributions filterable. A parent can name an earlier anchor. Package authors can export reusable policies through `defineExtension({ ..., outlines: [{ id: "field/evidence", include: ["field/measurement"] }] })`. Enabling the package's extension makes those views available in local metadata.

```ts
import { schema } from "@docs-sdk-dev/core"
import { content, defineContentType } from "@docs-sdk-dev/core/extensions"

export const measurement = defineContentType({
  id: "field/measurement",
  name: "measurement",
  kind: "block",
  version: 1,
  schema: schema.object({ label: schema.string() }),
  fallback: (data) => data.label,
  project: (data) => [content.paragraph(data.label), content.paragraph("Verified in the field.")],
  outline: (data) => [
    { block: 0, title: data.label, kind: "measurement", anchor: "measurement", level: 3 },
    { block: 1, title: "Verification", kind: "verification", anchor: "verification", level: 4 },
  ],
})
```

Choose IDs that are unique within the document when the same type can be used more than once. The compiler assigns anchors to the rendered fallback. Include `renderDefault()` when wrapping the projection in a custom renderer so that links, Reader excerpts and search keep resolving the same content.

Generated OpenAPI references give parameter and response rows their own semantic anchors. A registered `Example` or `Playground` can opt in with an `outline` label and an optional stable `anchor`. For example, `<Playground ref="button-basic" outline="Try the button" anchor="try-button" />` links to the example region and reads its portable body.

---
description: "Compose semantic outlines, reading preferences, progress, and feedback in Solid or React."
---

# Outline, reading and feedback

Solid and React expose the same outline data and interaction contracts. In Next.js, import the React primitives directly. Use plain links for the outline and add the client binding to highlight the active location and follow nested scroll containers.

## Select an outline view

```ts
import { defineOutline, outlineTree, type Identity, type createReader } from "@docs-sdk-dev/reader"

export function documentationOutline(reader: ReturnType<typeof createReader>, identity: Identity) {
  const view = defineOutline({ mode: "full", include: ["section", "heading", "api-endpoint"], depth: [2, 6] })
  return outlineTree(reader.outline(identity, view) ?? [])
}
```

The full view includes all rendered levels. The compact view keeps the shallowest headings in each section alongside semantic contributions. Use `include` and `depth` to select the nodes for a particular surface. The filters preserve the original anchors, and each node refers to its nearest included parent. `reader.read(identity, entry.section, entry.anchor)` reads the Markdown for a section, heading or independent semantic anchor.

## Compose a custom outline

```tsx react
import { Outline } from "@docs-sdk-dev/react/outline"

export function DocumentOutline({ entries }: { entries: readonly { anchor: string; text: string; level: number }[] }) {
  return (
    <Outline.Root aria-label="On this page">
      <Outline.List>
        {entries.map(entry => (
          <Outline.Item key={entry.anchor}>
            <Outline.Label entry={entry} />
          </Outline.Item>
        ))}
      </Outline.List>
    </Outline.Root>
  )
}
```

The same parts are available from `@docs-sdk-dev/solid/outline`. `DocsPage` and the Runtime-bound `Document.Root` attach outline tracking to their document surface. In a custom host, mark the container `data-docs-page` and add `<ScrollSpy />` inside it. Mark a nested scrolling pane `data-docs-scroll-root` or pass it explicitly. Use `useOutline` in React or `createOutlineBinding` in Solid when composing a custom active indicator. Each surface tracks its links independently. Use distinct element IDs across documents when relying on native browser fragment navigation.

## Add reading controls

`Reading.Progress` measures the nearest document article and its scroll pane. Pass a numerical `value` for a controlled progress indicator or `null` for indeterminate progress. `Reading.Mode` uses the `mode` preference, and `Reading.Preference` accepts another preference name. A host supplies the values, current choice, allowed actions and persistence through `createReadingPreferences`.

```tsx react
"use client"

import { createReadingPreferences, Reading } from "@docs-sdk-dev/react/reading"

export function ReadingControls({ preferences }: { preferences: ReturnType<typeof createReadingPreferences> }) {
  return <>
    <Reading.Progress label="Reading progress" />
    <Reading.Mode behavior={preferences} label="Display mode" />
  </>
}
```

## Send feedback through the host

Create feedback state per document view with `createFeedbackBehavior({ allowed, submit })` from `@docs-sdk-dev/react/feedback` or `@docs-sdk-dev/solid/feedback`. Place `Feedback.Trigger` and `Feedback.Status` inside `Feedback.Root`. The behavior checks the host policy when a choice is submitted and prevents concurrent submissions. The status region receives `idle`, `pending`, `sent` or `error` for localized rendering. The host owns authorization and storage on the submission endpoint. In Next.js, instantiate this behavior in a Client Component and keep private credentials behind the application's server boundary.

## Contribute semantic anchors from an extension

An extension content type may return one entry or several from its `outline(data)` callback. Set `block` to the zero-based index of a structured block in its portable projection. A heading retains the compiler's heading anchor. A non-heading block may declare an explicit anchor and outline level and defaults to level 3. Use `kind` to make different contributions filterable.

```ts
import { schema } from "@docs-sdk-dev/core"
import { content, defineContentType } from "@docs-sdk-dev/core/extensions"

export const measurement = defineContentType({
  id: "field/measurement",
  name: "measurement",
  kind: "block",
  version: 1,
  schema: schema.object({ label: schema.string() }),
  fallback: data => data.label,
  project: data => [content.paragraph(data.label), content.paragraph("Verified in the field.")],
  outline: data => [
    { block: 0, title: data.label, kind: "measurement", anchor: "measurement", level: 3 },
    { block: 1, title: "Verification", kind: "verification", anchor: "verification", level: 4 },
  ],
})
```

Choose IDs that are unique within the document when the same type can be used more than once. The compiler assigns anchors to the rendered fallback. Include `renderDefault()` when wrapping the projection in a custom renderer so that links, Reader excerpts and search keep resolving the same content.

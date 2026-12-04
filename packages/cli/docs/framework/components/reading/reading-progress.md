# Reading Progress

## Interactive preview

Scroll the sample article to measure reading progress from 0 to 100.

## Usage and source code

```tsx
import { Reading } from "@docs-sdk-dev/solid/reading"

export function Progress(props: { article: HTMLElement; viewport: HTMLElement }) {
  return (
    <Reading.Progress
      label="Article reading progress"
      article={props.article}
      viewport={props.viewport}
    />
  )
}
```

## Anatomy

Give `Reading.Progress` an accessible `label`. For a nested scroller, pass `article` and `viewport` elements in Solid or their refs in React. When omitted, the component finds the article and scroll root from its surrounding document. It renders the UI SDK Progress value, track and indicator until you supply custom children.

## State, styling and accessibility

Scroll the inside panel to observe progress. In measured mode, calculations respond to the scroll surface and content size. A finite controlled number is clamped to 0–100, and `null` represents indeterminate progress. Give the control a readable label.

## Rendering and projection

A controlled value can render on the server; element observation starts once the browser owns the scroll surface.

## API reference

[`@docs-sdk-dev/solid/reading`](../../../reference/api/solid-reading.md)

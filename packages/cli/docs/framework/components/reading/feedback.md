# Feedback

## Interactive preview

Helpful writes to the browser. Reject writes to display error and then retry.

## Usage and source code

| Host     | Import                               |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/feedback`       |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { createFeedbackBehavior, Feedback } from "@docs-sdk-dev/solid/feedback"

export function Helpful(props: { send(value: string): Promise<void> }) {
  const feedback = createFeedbackBehavior({
    allowed: value => value === "yes",
    submit: value => props.send(value),
  })
  return <Feedback.Root label="Was this guide helpful?" behavior={feedback}>
    <Feedback.Trigger value="yes">Helpful</Feedback.Trigger>
    <Feedback.Status>{status => status === "sent" ? "Feedback sent" : status}</Feedback.Status>
  </Feedback.Root>
}
```

The preview writes its authorized value to this browser's storage. Enable **Reject writes** to exercise the error path and turn it off to retry.

## Anatomy

`Root` provides one behavior to the labelled group. `Trigger` takes a value. `Status` takes a render function for `idle`, `pending`, `sent` and `error`.

## State, styling and accessibility

`send(value)` returns false for a denied value, an in-flight submission or a rejected host write. While pending, each button is disabled. Provide a useful status message to the live region and keep the retry label visible after errors.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. Configure submission and permission in the receiving host. A rendered document and its Markdown can stand alone without a transport.

## API reference

[React feedback declarations](../../../reference/api/react-feedback.md). [Feedback behavior](../../behaviors/reading.md#createfeedbackbehavior).

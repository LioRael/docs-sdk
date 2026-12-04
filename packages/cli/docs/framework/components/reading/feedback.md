# Feedback

## Interactive preview

Helpful writes to the browser. Reject writes to display error and then retry.

## Usage and source code

```tsx
import { createFeedbackBehavior, Feedback } from "@docs-sdk-dev/solid/feedback"

export function Helpful(props: { send(value: string): Promise<void> }) {
  const feedback = createFeedbackBehavior({
    allowed: (value) => value === "yes",
    submit: (value) => props.send(value),
  })
  return (
    <Feedback.Root label="Was this guide helpful?" behavior={feedback}>
      <Feedback.Trigger value="yes">Helpful</Feedback.Trigger>
      <Feedback.Status>
        {(status) => (status === "sent" ? "Feedback sent" : status)}
      </Feedback.Status>
    </Feedback.Root>
  )
}
```

Select **Helpful** to watch the submission status. Turn on **Reject writes** to simulate a failed write, then turn it off and retry. The preview writes to browser storage. In production, verify the user’s permissions and document identity in the receiving service.

## Anatomy

`Root` provides one behavior to the labelled group. `Trigger` takes a value. `Status` takes a render function for `idle`, `pending`, `sent` and `error`.

## State, styling and accessibility

`send(value)` returns false for a denied value, an in-flight submission or a rejected host write. While pending, each button is disabled. Provide a useful status message to the live region and keep the retry label visible after errors.

## Rendering and projection

Configure submission and permission in the receiving host. A rendered document and its Markdown can stand alone without a transport.

## API reference

[`@docs-sdk-dev/solid/feedback`](../../../reference/api/solid-feedback.md)

[Feedback behavior](../../behaviors/reading.md#createfeedbackbehavior).

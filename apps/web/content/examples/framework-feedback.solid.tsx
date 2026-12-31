import { createSignal, onCleanup } from "solid-js"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox"
import { Feedback, createFeedbackBehavior } from "@docs-sdk-dev/solid/feedback"
import "./_shared/demo.css"
import "./framework-feedback.css"

export default function FeedbackExample() {
  const [failure, setFailure] = createSignal(false)
  const behavior = createFeedbackBehavior({
    once: true,
    allowed: (value) => value === "helpful",
    async submit(value) {
      await new Promise((resolve) => setTimeout(resolve, 300))
      if (failure()) throw new Error("Storage unavailable")
      localStorage.setItem("docs-sdk:framework-demo-feedback", value)
    },
  })
  const [trace, setTrace] = createSignal([behavior.status()])
  onCleanup(
    behavior.subscribe(() => setTrace((values) => [...values.slice(-5), behavior.status()])),
  )
  return (
    <div class="framework-demo">
      <div class="framework-actions">
        <Checkbox
          class="framework-reject"
          checked={failure()}
          onCheckedChange={setFailure}
          aria-label="Reject writes"
        >
          <CheckboxIndicator>✓</CheckboxIndicator>
        </Checkbox>
        Reject writes
      </div>
      <Feedback.Root behavior={behavior} label="Was this guide helpful?">
        <Feedback.Trigger value="helpful">Helpful</Feedback.Trigger>{" "}
        <Feedback.Trigger value="out-of-scope">Report another page</Feedback.Trigger>
        <div class="framework-actions framework-feedback-state">
          <Feedback.Status>{(status) => `Status ${status}`}</Feedback.Status>
          <Feedback.Retry>Retry</Feedback.Retry>
        </div>
      </Feedback.Root>
      <output aria-label="Feedback event trace">{trace().join(" → ")}</output>
    </div>
  )
}

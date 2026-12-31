/** @jsxImportSource react */
"use client"

import { useEffect, useRef, useState } from "react"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox"
import { Feedback, createFeedbackBehavior } from "@docs-sdk-dev/react/feedback"
import "./_shared/demo.css"
import "./framework-feedback.css"

export default function FeedbackExample() {
  const failure = useRef(false)
  const [checked, setChecked] = useState(false)
  const [trace, setTrace] = useState<string[]>([])
  const [behavior] = useState(() =>
    createFeedbackBehavior({
      once: true,
      allowed: (value) => value === "helpful",
      async submit(value) {
        await new Promise((resolve) => setTimeout(resolve, 300))
        if (failure.current) throw new Error("Storage unavailable")
        localStorage.setItem("docs-sdk:framework-demo-feedback", value)
      },
    }),
  )
  useEffect(() => {
    setTrace([behavior.status()])
    return behavior.subscribe(() => {
      setTrace((values) => [...values.slice(-5), behavior.status()])
    })
  }, [behavior])
  return (
    <div className="framework-demo">
      <div className="framework-actions">
        <Checkbox
          className="framework-reject"
          checked={checked}
          onCheckedChange={(value) => {
            failure.current = value === true
            setChecked(failure.current)
          }}
          aria-label="Reject writes"
        >
          <CheckboxIndicator>✓</CheckboxIndicator>
        </Checkbox>
        Reject writes
      </div>
      <Feedback.Root behavior={behavior} label="Was this guide helpful?">
        <Feedback.Trigger value="helpful">Helpful</Feedback.Trigger>{" "}
        <Feedback.Trigger value="out-of-scope">Report another page</Feedback.Trigger>
        <div className="framework-actions framework-feedback-state">
          <Feedback.Status>{(status) => `Status ${status}`}</Feedback.Status>
          <Feedback.Retry>Retry</Feedback.Retry>
        </div>
      </Feedback.Root>
      <output aria-label="Feedback event trace">{trace.join(" → ")}</output>
    </div>
  )
}

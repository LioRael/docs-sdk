import { createElement as h, Fragment, useState } from "react"
import { Outline, ScrollSpy } from "@docs-sdk-dev/react/outline"
import { Reading, createReadingPreferences } from "@docs-sdk-dev/react/reading"
import { Feedback, createFeedbackBehavior } from "@docs-sdk-dev/react/feedback"

let preference = "full"
const mode = createReadingPreferences({ mode: { values: ["full", "compact", "locked"] } }, {
  read: () => ({ mode: preference }),
  change: (_, value) => { preference = value },
  allowed: (_, value) => value !== "locked",
})
let attempts = 0
const feedback = createFeedbackBehavior({
  allowed: value => value === "yes",
  async submit() {
    await new Promise(resolve => setTimeout(resolve, 100))
    if (++attempts === 1) throw new Error("Try again")
  },
})
const link = (anchor: string, text: string, level: number) => h(Outline.Item, { key: anchor }, h(Outline.Label, { entry: { anchor, text, level } }))
export function ReadingFixture() {
  const [changed, setChanged] = useState(false)
  const second = changed ? "updated" : "second"
  return h("section", { "data-docs-page": "" },
    h("button", { onClick: () => setChanged(true) }, "Update headings"),
    h(Outline.Root, { "aria-label": "Document outline" }, h(Outline.List, null, link("first", "First", 2), link(second, "Read next", 3))),
    h("div", { "data-docs-scroll-root": "", style: { height: 100, overflow: "auto" } },
      h("article", null, h("h2", { id: "first" }, "First heading"), h("p", { style: { height: 320 } }, "Body"),
        h("h3", { id: second }, "Second heading"), h("p", { style: { height: 250 } }, "More body"))),
    h(Reading.Progress, { label: "Read progress" }),
    h(Reading.Mode, { label: "Display mode", behavior: mode }),
    h(Feedback.Root, { label: "Was this helpful?", behavior: feedback, children: h(Fragment, null,
      h(Feedback.Trigger, { value: "yes", children: "Yes" }), h(Feedback.Trigger, { value: "denied", children: "Denied" }),
      h(Feedback.Status, { children: status => status })) }),
    h(ScrollSpy),
  )
}

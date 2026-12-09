/** @jsxImportSource react */
"use client"

import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { createDocumentNavigationActions } from "@docs-sdk-dev/web/agent"
import "./_shared/demo.css"

const allowed = "/framework/components/code/code-block/"
const unlisted = "/framework/components/disclosure/tabs/"

export default function AgentActionsExample() {
  const [target, setTarget] = useState("No action has run.")
  const actions = createDocumentNavigationActions(
    () => [{ href: allowed, label: "Code Block", kind: "document" }],
    (route) => setTarget("Resolved " + route),
  )
  const open = (route: string) => {
    const outcome = actions.open(route)
    if (!outcome.ok) setTarget("Denied " + route)
  }
  return (
    <div className="framework-demo">
      <div className="framework-actions">
        <Button onClick={() => open(allowed)}>Open allowed target</Button>
        <Button onClick={() => open(unlisted)}>Open unlisted target</Button>
      </div>
      <output>{target}</output>
    </div>
  )
}

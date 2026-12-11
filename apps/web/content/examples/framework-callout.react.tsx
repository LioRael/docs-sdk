/** @jsxImportSource react */
"use client"

import { Callout } from "@docs-sdk-dev/react/content/client"

export default function CalloutExample() {
  return (
    <Callout.Root type="tip">
      <Callout.Title>Keep artifact URLs stable</Callout.Title>
      <Callout.Content>
        <p>Readers resolve the Markdown path recorded in the manifest.</p>
        <p>Keep a redirect if a published path moves.</p>
      </Callout.Content>
    </Callout.Root>
  )
}

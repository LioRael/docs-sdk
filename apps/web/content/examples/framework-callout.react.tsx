/** @jsxImportSource react */
"use client"

import { Callout } from "@docs-sdk-dev/react/content/client"

export default function CalloutExample() {
  return (
    <Callout.Root>
      <Callout.Title>Keep artifact URLs stable</Callout.Title>
      <Callout.Content>Readers resolve the Markdown path recorded in the manifest.</Callout.Content>
    </Callout.Root>
  )
}

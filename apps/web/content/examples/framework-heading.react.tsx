/** @jsxImportSource react */
"use client"

import { Heading } from "@docs-sdk-dev/react/content/client"
import "./_shared/demo.css"

export default function HeadingExample() {
  return (
    <div className="framework-demo">
      <Heading.Root anchor="published-artifacts-demo" depth={3}>
        Published artifacts
      </Heading.Root>
      <Heading.Anchor anchor="published-artifacts-demo">Link to published artifacts</Heading.Anchor>
    </div>
  )
}

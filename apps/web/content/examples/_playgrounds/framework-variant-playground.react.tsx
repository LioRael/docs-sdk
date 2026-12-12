/** @jsxImportSource react */
"use client"

import { Reference } from "@docs-sdk-dev/react/content/client"

export function PreviewLabel(props: {
  /** Link text for the framework guide. */
  label: string
}) {
  return (
    <Reference.Link href="/framework/hosts/">
      {props.label || "Read the framework guide"}
    </Reference.Link>
  )
}

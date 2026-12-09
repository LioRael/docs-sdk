/** @jsxImportSource react */
"use client"

import { CopyButton } from "@docs-sdk-dev/react/copy"

export default function CopyExample() {
  return (
    <CopyButton text="https://docs-sdk.dev/" copied="URL copied" failed="Copy failed">
      Copy documentation URL
    </CopyButton>
  )
}

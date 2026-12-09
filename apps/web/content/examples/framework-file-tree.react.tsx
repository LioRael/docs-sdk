/** @jsxImportSource react */
"use client"

import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { FileTree, createFileTreeBehavior } from "@docs-sdk-dev/react/content/client"
import "./_shared/demo.css"

const items = [
  { value: "content", label: "content", children: [{ value: "guide", label: "guide.mdx" }] },
]

export default function FileTreeExample() {
  const [file, setFile] = useState("None")
  const [tree] = useState(() => createFileTreeBehavior())
  return (
    <div className="framework-demo">
      <FileTree.Root
        aria-label="Example source files"
        items={items}
        controller={tree}
        onAction={(value) => {
          if (value === "guide") setFile("guide.mdx")
        }}
      />
      <Button onClick={() => tree.reveal("guide")}>Reveal guide.mdx</Button>
      <output>Opened file {file}</output>
    </div>
  )
}

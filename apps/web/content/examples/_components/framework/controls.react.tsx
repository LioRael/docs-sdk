/** @jsxImportSource react */
"use client"

import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { CodeBlock, createCodeBlockBehavior, ContentTabs } from "@docs-sdk-dev/react/content/client"

import "./demo.css"

const source = {
  title: "retention.ts",
  language: "ts",
  value: "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
}

export function CodeBlockExample() {
  const [clipboard, setClipboard] = useState("")
  const [code] = useState(() =>
    createCodeBlockBehavior(
      () => source,
      async (text) => {
        await navigator.clipboard.writeText(text)
        setClipboard(text)
      },
    ),
  )
  return (
    <div className="framework-demo">
      <CodeBlock.Root behavior={code}>
        <CodeBlock.Header>
          <CodeBlock.Title />{" "}
          <small>
            <CodeBlock.Language />
          </small>
          <div className="framework-actions">
            <CodeBlock.CollapseTrigger label="Toggle code visibility">
              Expand or collapse
            </CodeBlock.CollapseTrigger>
            <CodeBlock.CopyTrigger label="Copy source">Copy</CodeBlock.CopyTrigger>
            <Button onClick={() => code.selectLine(3)}>Show line 3</Button>
          </div>
        </CodeBlock.Header>
        <CodeBlock.Viewport>
          <CodeBlock.LineNumbers />
          <code>
            {code.lines().map((_, index) => (
              <CodeBlock.Line key={index + 1} number={index + 1} />
            ))}
          </code>
        </CodeBlock.Viewport>
      </CodeBlock.Root>
      <output>Copied {clipboard.length} characters</output>
    </div>
  )
}

export function TabsExample() {
  const [value, setValue] = useState<string | null>("reader")
  return (
    <div className="framework-demo">
      <ContentTabs.Root value={value} onValueChange={setValue} activation="manual">
        <ContentTabs.List aria-label="Documentation role">
          <ContentTabs.Trigger value="reader">Reader</ContentTabs.Trigger>
          <ContentTabs.Trigger value="author">Author</ContentTabs.Trigger>
        </ContentTabs.List>
        <ContentTabs.Panel value="reader">Browse the published guide.</ContentTabs.Panel>
        <ContentTabs.Panel value="author">
          Edit a source page and rebuild the publication.
        </ContentTabs.Panel>
      </ContentTabs.Root>
      <output>Selected tab {value}</output>
    </div>
  )
}

export function PreviewLabel(props: { label: string }) {
  return <a href="/framework/hosts/">{props.label || "Read the framework guide"}</a>
}

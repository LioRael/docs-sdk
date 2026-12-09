/** @jsxImportSource react */
"use client"

import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/react/content/client"
import { copyIcon } from "@docs-sdk-dev/web/copy"
import "./_shared/demo.css"
import "./framework-code-block.css"

const source = {
  title: "retention.ts",
  language: "ts",
  value: "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
}

export default function CodeBlockExample() {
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
          <CodeBlock.Title />
          <div className="code-copy-caption">
            <CodeBlock.CopyTrigger label="Copy source" className="copy copy-icon">
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox={copyIcon.viewBox}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <g data-copy-idle="">
                  <rect {...copyIcon.front} />
                  <path d={copyIcon.outline} />
                </g>
                <path data-copy-confirm="" d={copyIcon.confirm} />
              </svg>
            </CodeBlock.CopyTrigger>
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
        <div className="framework-actions code-demo-actions">
          <CodeBlock.CollapseTrigger label="Toggle code visibility">
            Expand or collapse
          </CodeBlock.CollapseTrigger>
          <Button onClick={() => code.selectLine(3)}>Show line 3</Button>
        </div>
      </CodeBlock.Root>
      <output>Copied {clipboard.length} characters</output>
    </div>
  )
}

import { createSignal, For } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/solid/content"
import { copyIcon } from "@docs-sdk-dev/web/copy"
import "./_shared/demo.css"
import "./framework-code-block.css"

const source = {
  title: "retention.ts",
  language: "ts",
  value: "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
}

export default function CodeBlockExample() {
  const [clipboard, setClipboard] = createSignal("")
  const code = createCodeBlockBehavior(
    () => source,
    async (text) => {
      await navigator.clipboard.writeText(text)
      setClipboard(text)
    },
  )
  return (
    <div class="framework-demo">
      <CodeBlock.Root behavior={code}>
        <CodeBlock.Header>
          <CodeBlock.Title />
          <div class="code-copy-caption">
            <CodeBlock.CopyTrigger label="Copy source" className="copy copy-icon">
              <svg
                aria-hidden="true"
                width="14"
                height="14"
                viewBox={copyIcon.viewBox}
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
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
            <For each={code.lines()}>{(_, index) => <CodeBlock.Line number={index() + 1} />}</For>
          </code>
        </CodeBlock.Viewport>
        <div class="framework-actions code-demo-actions">
          <CodeBlock.CollapseTrigger label="Toggle code visibility">
            Expand or collapse
          </CodeBlock.CollapseTrigger>
          <Button onClick={() => code.selectLine(3)}>Show line 3</Button>
        </div>
      </CodeBlock.Root>
      <output>
        Collapsed {String(code.collapsed())} · Selected line {code.selectedLine() ?? "none"} ·
        Copied {clipboard().length} characters
      </output>
    </div>
  )
}

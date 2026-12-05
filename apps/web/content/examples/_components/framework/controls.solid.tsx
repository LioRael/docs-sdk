import { createSignal, For, onCleanup } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { Checkbox, CheckboxIndicator } from "@ui-sdk/solid/checkbox"
import {
  Accordion,
  CodeBlock,
  CodeGroup,
  ContentTabs,
  PackageInstall,
  createCodeBlockBehavior,
} from "@docs-sdk-dev/solid/content"
import { CopyButton } from "@docs-sdk-dev/solid/content/copy"
import { Feedback, createFeedbackBehavior } from "@docs-sdk-dev/solid/feedback"

import { copyIcon } from "@docs-sdk-dev/web/copy"

import "./demo.css"

const source = {
  title: "retention.ts",
  language: "ts",
  value: "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
}

export function CodeBlockExample() {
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

export function CopyExample() {
  return (
    <div class="framework-demo">
      <CopyButton text="https://docs-sdk.dev/" copied="URL copied" failed="Copy failed">
        Copy documentation URL
      </CopyButton>
    </div>
  )
}

export function TabsExample() {
  const [value, setValue] = createSignal<string | null>("reader")
  return (
    <div class="framework-demo">
      <ContentTabs.Root value={value()} onValueChange={setValue} activation="manual">
        <ContentTabs.List aria-label="Documentation role">
          <ContentTabs.Trigger value="reader">Reader</ContentTabs.Trigger>
          <ContentTabs.Trigger value="author">Author</ContentTabs.Trigger>
        </ContentTabs.List>
        <ContentTabs.Panel value="reader">Browse the published guide.</ContentTabs.Panel>
        <ContentTabs.Panel value="author">
          Edit a source page and rebuild the publication.
        </ContentTabs.Panel>
      </ContentTabs.Root>
      <output>Selected tab {value()}</output>
    </div>
  )
}

export function CodeGroupExample() {
  return (
    <div class="framework-demo">
      <CodeGroup.Root defaultValue="inspect">
        <CodeGroup.List aria-label="Example commands">
          <CodeGroup.Trigger value="inspect">Inspect</CodeGroup.Trigger>
          <CodeGroup.Trigger value="build">Build</CodeGroup.Trigger>
        </CodeGroup.List>
        <CodeGroup.Panel value="inspect">
          <pre>
            <code>bun run docs check --root apps/web</code>
          </pre>
        </CodeGroup.Panel>
        <CodeGroup.Panel value="build">
          <pre>
            <code>bun run docs build --root apps/web</code>
          </pre>
        </CodeGroup.Panel>
      </CodeGroup.Root>
    </div>
  )
}

export function InstallExample() {
  return (
    <div class="framework-demo">
      <PackageInstall.Root defaultValue="npm">
        <PackageInstall.List aria-label="Package manager">
          <PackageInstall.Trigger value="npm">npm</PackageInstall.Trigger>
          <PackageInstall.Trigger value="bun">Bun</PackageInstall.Trigger>
        </PackageInstall.List>
        <PackageInstall.Panel value="npm">
          <PackageInstall.Command value="npm install @docs-sdk-dev/core" />{" "}
          <PackageInstall.CopyTrigger value="npm install @docs-sdk-dev/core">
            Copy npm command
          </PackageInstall.CopyTrigger>
        </PackageInstall.Panel>
        <PackageInstall.Panel value="bun">
          <PackageInstall.Command value="bun add @docs-sdk-dev/core" />{" "}
          <PackageInstall.CopyTrigger value="bun add @docs-sdk-dev/core">
            Copy Bun command
          </PackageInstall.CopyTrigger>
        </PackageInstall.Panel>
      </PackageInstall.Root>
    </div>
  )
}

export function AccordionExample() {
  return (
    <div class="framework-demo">
      <Accordion.Root defaultValue={["capture"]} multiple>
        <Accordion.Item value="capture">
          <Accordion.Header>
            <Accordion.Trigger>Capture</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel>Read the source files and declared dependencies.</Accordion.Panel>
        </Accordion.Item>
        <Accordion.Item value="publish">
          <Accordion.Header>
            <Accordion.Trigger>Publish</Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Panel>Write the manifest and its verified artifacts.</Accordion.Panel>
        </Accordion.Item>
      </Accordion.Root>
    </div>
  )
}

export function FeedbackExample() {
  const [failure, setFailure] = createSignal(false)
  const behavior = createFeedbackBehavior({
    allowed: (value) => value === "helpful",
    async submit(value) {
      await new Promise((resolve) => setTimeout(resolve, 300))
      if (failure()) throw new Error("Storage unavailable")
      localStorage.setItem("docs-sdk:framework-demo-feedback", value)
    },
  })
  const [trace, setTrace] = createSignal([behavior.status()])
  onCleanup(
    behavior.subscribe(() => setTrace((values) => [...values.slice(-5), behavior.status()])),
  )
  return (
    <div class="framework-demo">
      <div class="framework-actions">
        <Checkbox checked={failure()} onCheckedChange={setFailure} aria-label="Reject writes">
          <CheckboxIndicator>✓</CheckboxIndicator>
        </Checkbox>
        Reject writes
      </div>
      <Feedback.Root behavior={behavior} label="Was this guide helpful?">
        <Feedback.Trigger value="helpful">Helpful</Feedback.Trigger>{" "}
        <Feedback.Trigger value="out-of-scope">Report another page</Feedback.Trigger>
        <Feedback.Status>{(status) => `Status ${status}`}</Feedback.Status>
      </Feedback.Root>
      <output aria-label="Feedback event trace">{trace().join(" → ")}</output>
    </div>
  )
}

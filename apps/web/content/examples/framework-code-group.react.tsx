/** @jsxImportSource react */
"use client"

import { CodeGroup } from "@docs-sdk-dev/react/content/client"
import "./_shared/demo.css"

export default function CodeGroupExample() {
  return (
    <div className="framework-demo">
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

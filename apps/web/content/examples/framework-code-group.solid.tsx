import { CodeGroup } from "@docs-sdk-dev/solid/content"
import "./_shared/demo.css"

export default function CodeGroupExample() {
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

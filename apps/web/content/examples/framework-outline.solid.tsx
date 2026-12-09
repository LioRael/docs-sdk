import { Heading } from "@docs-sdk-dev/solid/content"
import { Outline } from "@docs-sdk-dev/solid/outline"
import "./_shared/demo.css"

const entry = { anchor: "reference-outline-target", text: "Publication manifest", level: 3 }

export default function OutlineExample() {
  return (
    <div class="framework-demo">
      <Outline.Root aria-label="Example outline">
        <Outline.List>
          <Outline.Item>
            <Outline.Label entry={entry} />
          </Outline.Item>
        </Outline.List>
      </Outline.Root>
      <Heading.Root anchor={entry.anchor} depth={3}>
        {entry.text}
      </Heading.Root>
    </div>
  )
}

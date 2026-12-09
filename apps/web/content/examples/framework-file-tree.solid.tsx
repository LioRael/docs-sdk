import { createSignal } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { FileTree, createFileTreeBehavior } from "@docs-sdk-dev/solid/content/interactive"
import "./_shared/demo.css"

const items = [
  { value: "content", label: "content", children: [{ value: "guide", label: "guide.mdx" }] },
]

export default function FileTreeExample() {
  const [file, setFile] = createSignal("None")
  const tree = createFileTreeBehavior()
  return (
    <div class="framework-demo">
      <FileTree.Root
        aria-label="Example source files"
        items={items}
        controller={tree}
        onAction={(value) => {
          if (value === "guide") setFile("guide.mdx")
        }}
      />
      <Button onClick={() => tree.reveal("guide")}>Reveal guide.mdx</Button>
      <output>Opened file {file()}</output>
    </div>
  )
}

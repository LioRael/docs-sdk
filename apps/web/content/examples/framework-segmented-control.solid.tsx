import { createSignal } from "solid-js"
import { SegmentedControl } from "@docs-sdk-dev/solid/content"
import "@docs-sdk-dev/web/segmented-control.css"
import "./_shared/demo.css"

export default function SegmentedControlExample() {
  const [value, setValue] = createSignal<string | null>("npm")
  return (
    <div class="framework-demo">
      <SegmentedControl.Root aria-label="Package manager" value={value()} onValueChange={setValue}>
        <SegmentedControl.Item value="npm">npm</SegmentedControl.Item>
        <SegmentedControl.Item value="pnpm">pnpm</SegmentedControl.Item>
        <SegmentedControl.Item value="bun">Bun</SegmentedControl.Item>
      </SegmentedControl.Root>
      <output>Selected manager {value()}</output>
    </div>
  )
}

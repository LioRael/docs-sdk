import { createMemo, createSignal } from "solid-js"
import { DimensionSelect } from "@docs-sdk-dev/solid/dimension-picker"
import "./_shared/demo.css"

export default function DimensionPickerExample() {
  const [selected, setSelected] = createSignal("solid")
  const choices = createMemo(() => [
    { value: "solid", label: "Solid", available: true, current: selected() === "solid" },
    { value: "react", label: "React", available: true, current: selected() === "react" },
  ])
  return (
    <div class="framework-demo">
      <DimensionSelect label="Example framework" choices={choices()} select={setSelected} />
      <output>Framework {selected()}</output>
    </div>
  )
}

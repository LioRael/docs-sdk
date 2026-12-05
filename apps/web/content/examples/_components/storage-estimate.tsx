import { createSignal } from "solid-js"
import { Input } from "@ui-sdk/solid/input"

export default function StorageEstimate(props: { dailyGB: number }) {
  const [days, setDays] = createSignal(7)
  return (
    <label>
      Days to retain{" "}
      <Input
        type="number"
        min="1"
        value={String(days())}
        onValueChange={(value) => setDays(Math.max(1, Number(value) || 1))}
      />{" "}
      <output>{days() * props.dailyGB} GB</output>
    </label>
  )
}

import { createSignal } from "solid-js"

export default function StorageEstimate(props: { dailyGB: number }) {
  const [days, setDays] = createSignal(7)
  return (
    <label>
      Days to retain{" "}
      <input
        type="number"
        min="1"
        value={days()}
        onInput={(event) => setDays(Math.max(1, event.currentTarget.valueAsNumber || 1))}
      />{" "}
      <output>{days() * props.dailyGB} GB</output>
    </label>
  )
}

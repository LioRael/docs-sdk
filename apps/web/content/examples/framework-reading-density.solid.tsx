import { createSignal } from "solid-js"
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"
import "./_shared/demo.css"

export default function ReadingDensityExample() {
  const [density, setDensity] = createSignal<string>()
  const behavior = createReadingPreferences(
    { density: { values: ["comfortable", "compact", "wide"], default: "comfortable" } },
    {
      read(): Record<string, string> {
        const current = density()
        return current === undefined ? {} : { density: current }
      },
      allowed: (_name, value) => value !== "wide",
      change: (_name, value) => setDensity(value),
    },
  )

  return (
    <div class="framework-demo">
      <Reading.Preference name="density" label="Reading density" behavior={behavior} />
      <output>Density {density() ?? "comfortable"}</output>
    </div>
  )
}

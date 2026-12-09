/** @jsxImportSource react */
"use client"

import { useMemo, useState } from "react"
import { Reading, createReadingPreferences } from "@docs-sdk-dev/react/reading"
import "./_shared/demo.css"

export default function ReadingDensityExample() {
  const [density, setDensity] = useState<string>()
  const behavior = useMemo(
    () =>
      createReadingPreferences(
        { density: { values: ["comfortable", "compact", "wide"], default: "comfortable" } },
        {
          read: (): Record<string, string> => (density === undefined ? {} : { density }),
          allowed: (_name, value) => value !== "wide",
          change: (_name, value) => setDensity(value),
        },
      ),
    [density],
  )

  return (
    <div className="framework-demo">
      <Reading.Preference name="density" label="Reading density" behavior={behavior} />
      <output>Density {density ?? "comfortable"}</output>
    </div>
  )
}

/** @jsxImportSource react */
"use client"

import { useState } from "react"
import { DimensionSelect } from "@docs-sdk-dev/react/dimension-picker"
import "./_shared/demo.css"

export default function DimensionPickerExample() {
  const [selected, setSelected] = useState("react")
  const choices = [
    { value: "solid", label: "Solid", available: true, current: selected === "solid" },
    { value: "react", label: "React", available: true, current: selected === "react" },
  ]
  return (
    <div className="framework-demo">
      <DimensionSelect label="Example framework" choices={choices} select={setSelected} />
      <output>Framework {selected}</output>
    </div>
  )
}

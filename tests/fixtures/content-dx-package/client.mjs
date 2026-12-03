import { createElement, useState } from "react"

if (typeof window !== "undefined") window.__docsDxCounterLoaded = true

export default function ReleaseCounter() {
  const [value, setValue] = useState(0)
  return createElement("button", { onClick: () => setValue(value + 1) }, "Release counter " + value)
}

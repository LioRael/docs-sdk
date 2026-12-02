import { createElement, useEffect, useState } from "react"

export default function Decoy() { return createElement("p", null, "Wrong React export") }
export function Counter({ label = "react" }: { label?: string }) {
  const [value, setValue] = useState(0)
  useEffect(() => () => { window.dispatchEvent(new Event("disposed-react")) }, [])
  return createElement("button", { onClick: () => setValue(value + 1) }, label + " " + value)
}

export function GeneratedCounter() { return createElement(Counter, { label: "react-template" }) }

import { createElement, useEffect, useState, useSyncExternalStore } from "react"

export default function Decoy() { return createElement("p", null, "Wrong React export") }
type Bridge = import("@docs-sdk-dev/core/context").ContextController
export function Counter({ label = "react", docsContext }: { label?: string; docsContext?: Bridge }) {
  const radius = useSyncExternalStore(listener => docsContext?.subscribe("radius", listener) ?? (() => {}), () => docsContext?.get("radius"), () => undefined)
  const [value, setValue] = useState(0)
  useEffect(() => () => { window.dispatchEvent(new Event("disposed-react")) }, [])
  return createElement("div", null,
    createElement("button", {onClick: () => setValue(value + 1)}, label + " " + value),
    docsContext && createElement("button", {onClick: () => docsContext.set("radius", Number(radius) + 1)}, "react radius " + radius))
}

export function GeneratedCounter(props: { docsContext?: Bridge }) { return createElement(Counter, { ...props, label: "react-template" }) }

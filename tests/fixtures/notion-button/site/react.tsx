import { createElement, useEffect } from "react"
import "./button.css"
export function Button() {
  useEffect(
    () => () => {
      window.dispatchEvent(new Event("dispose-button-react"))
    },
    [],
  )
  return createElement("button", { className: "example-button" }, "React CSS button")
}

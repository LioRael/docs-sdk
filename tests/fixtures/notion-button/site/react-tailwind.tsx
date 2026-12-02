import { createElement } from "react"
import "./utilities.css"
export function Button() {
  return createElement("button", { className: "rounded-full" }, "React utility button")
}

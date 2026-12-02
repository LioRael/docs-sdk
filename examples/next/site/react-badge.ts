import { createElement } from "react"

export default function Badge({ label, highlighted }: Record<string, unknown>) {
  return createElement("output", null, String(label ?? "") + (highlighted ? " selected" : ""))
}

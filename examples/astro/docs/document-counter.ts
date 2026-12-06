import { createElement } from "react"

export default function DocumentCounter(props: {
  value: number
  onValueChange(value: number): void
}) {
  return createElement(
    "button",
    { onClick: () => props.onValueChange(props.value + 1) },
    "Increase instance radius",
  )
}

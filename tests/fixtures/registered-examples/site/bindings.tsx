import { createElement } from "react"
export function Dial(props: {value: number; onValueChange(value: number): void}) {
  return createElement("label", null, "Radius", createElement("input", { type: "range", min: 0, max: 24, value: props.value, onChange: (event: any) => props.onValueChange(Number(event.currentTarget.value)) }))
}
export function ReactReading(props: {radius: number}) { return createElement("output", null, "React bound " + props.radius) }

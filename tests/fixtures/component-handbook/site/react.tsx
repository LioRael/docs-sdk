import { createElement, useState } from "react"
export default function ReactButton() {
  const [count, setCount] = useState(0)
  return createElement("button", { onClick: () => setCount(count + 1) }, "React count " + count)
}

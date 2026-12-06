/** @jsxImportSource react */
import { useState } from "react"

export default function ReactCounter() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>React count {count}</button>
}

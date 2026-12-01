/** @jsxImportSource react */
import { useState, type ReactNode } from "react"
import { Label } from "./label.tsx"

export default function Toggle(props: { title: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false)
  return <section className="toggle">
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><Label text={props.title} /></button>
    {open && <div className="toggle-body">{props.children}</div>}
  </section>
}

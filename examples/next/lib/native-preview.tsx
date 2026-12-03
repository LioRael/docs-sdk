"use client"

import { Playground, VariantPlayground } from "@docs-sdk-dev/react/client"
import type { ExampleControls } from "@docs-sdk-dev/core"

const controls: ExampleControls = {
  source: "site/react-badge.ts",
  export: "default",
  props: [
    { name: "label", kind: "string", value: "Demo badge" },
    { name: "highlighted", kind: "boolean", value: false },
  ],
}
const load = () => import("../site/react-badge").then((module) => module.default)

export function BadgePlayground() {
  return <Playground name="badge example" controls={controls} load={load} />
}

const variants = ["node", "bun"].map((runtime) => ({
  id: runtime,
  context: { runtime },
  load,
  controls: {
    ...controls,
    props: controls.props.map((control) =>
      control.name === "label" ? { ...control, value: runtime + " badge" } : control,
    ),
  },
}))
const initialContext = { runtime: "node" }

export function RuntimePlayground() {
  return (
    <VariantPlayground name="runtime badge" variants={variants} initialContext={initialContext} />
  )
}

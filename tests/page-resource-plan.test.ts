import { deepEqual, equal } from "node:assert/strict"
import { test } from "node:test"
import type { Artifact } from "@docs-sdk-dev/core"
import { selectedPageExample } from "../packages/web/src/page-resource-plan.ts"

test("page hints use locked or edition choices and leave unlocked choices to the host", () => {
  const solid = { id: "solid", source: "solid.ts", markdown: "", context: { framework: "solid" } }
  const react = { id: "react", source: "react.tsx", markdown: "", context: { framework: "react" } }
  const example: NonNullable<Artifact["example"]> = {
    id: "preview",
    source: solid.source,
    projectionContext: { framework: "solid" },
    variants: [solid, react],
  }
  equal(selectedPageExample(example, {}), undefined)
  deepEqual(selectedPageExample(example, { framework: "react" }), react)
  deepEqual(
    selectedPageExample(
      {
        ...example,
        contextScope: { values: { framework: "solid" }, locked: ["framework"] },
      },
      { framework: "react" },
    ),
    solid,
  )
})

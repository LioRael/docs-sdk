import type { Locator } from "playwright"
import { type JsonSchema } from "@docs-sdk-dev/core"
import { text } from "./operations-schemas.js"

const roles = [
  "alert",
  "button",
  "checkbox",
  "combobox",
  "dialog",
  "heading",
  "link",
  "menuitem",
  "option",
  "radio",
  "slider",
  "status",
  "switch",
  "tab",
  "tabpanel",
  "textbox",
] as const

export type Interaction = {
  role: (typeof roles)[number]
  name?: string
} & (
  | { action: "click" | "visible" | "hidden" | "focused" }
  | { action: "fill" | "press" | "text"; value: string }
)

export const interactionSchema: JsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["role", "action"],
  properties: {
    role: { enum: roles },
    name: text,
    action: text,
    value: text,
  },
  oneOf: [
    {
      additionalProperties: false,
      properties: {
        action: { enum: ["click", "visible", "hidden", "focused"] },
        role: { enum: roles },
        name: text,
      },
    },
    { required: ["value"], properties: { action: { enum: ["fill", "press", "text"] } } },
  ],
}

/** Limit every locator to the verified example, even on pages with several identical controls. */
export async function replayInteractions(
  host: Locator,
  actions: readonly Interaction[],
  signal?: AbortSignal,
) {
  for (const [index, step] of actions.entries()) {
    signal?.throwIfAborted()
    const target = host.getByRole(step.role, step.name ? { name: step.name, exact: true } : {})
    try {
      switch (step.action) {
        case "click":
          await target.click()
          break
        case "press":
          await target.press(step.value)
          break
        case "fill":
          await target.fill(step.value)
          break
        case "focused":
          await target.waitFor({ state: "visible" })
          if (!(await target.evaluate((node) => node.ownerDocument.activeElement === node)))
            throw new Error("Expected keyboard focus.")
          break
        case "text":
          await target.filter({ hasText: step.value }).waitFor({ state: "visible" })
          break
        case "visible":
        case "hidden":
          await target.waitFor({ state: step.action })
          break
      }
    } catch (error) {
      throw new Error(
        `Action ${index + 1} (${step.action} ${step.role}) failed. ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }
}

import type { Document as PublishedDocument } from "@docs-sdk-dev/core"

export type Policy = Exclude<
  NonNullable<PublishedDocument["presentation"]>["motion"],
  false | undefined
>
export type Kind = NonNullable<Policy["content"]>[number]
export type Trigger = Policy["on"][number]

export const defaultContextMotion: Policy = {
  on: ["context"],
  content: ["code", "preview", "prose"],
}

export function motionPolicy(page: HTMLElement, trigger: Trigger): Policy | undefined {
  const setting = page.dataset.docsMotion
  if (!setting) return
  if (setting === "context") return trigger === "context" ? defaultContextMotion : undefined
  const value = JSON.parse(setting) as Policy
  if (Array.isArray(value?.on) && value.on.includes(trigger)) return value
  if (trigger === "context" && !page.hasAttribute("data-docs-default-context-motion-off"))
    return defaultContextMotion
}

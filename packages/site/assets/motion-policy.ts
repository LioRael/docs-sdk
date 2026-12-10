import type { Document as PublishedDocument } from "@docs-sdk-dev/core"

export type Policy = Exclude<
  NonNullable<PublishedDocument["presentation"]>["motion"],
  false | undefined
>
export type Kind = NonNullable<Policy["content"]>[number]
export type Trigger = Policy["on"][number]

export function motionPolicy(page: HTMLElement, trigger: Trigger): Policy | undefined {
  if (!page.dataset.docsMotion) return
  const value = JSON.parse(page.dataset.docsMotion) as Policy
  if (Array.isArray(value?.on) && value.on.includes(trigger)) return value
}

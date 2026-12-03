import {createSignal, onSettled, For} from "solid-js"
import {dynamicContent, type ContextController} from "@docs-sdk-dev/core/context"
import type {ContentTree} from "@docs-sdk-dev/reader/content-schema"

const commands = dynamicContent(context => {
  const manager = context.get("packageManager")
  const framework = context.get("framework")
  return {schemaVersion: 1, blocks: [{type: "codeBlock", language: "sh", value: manager + (manager === "npm" ? " install " : " add ") + "@acme/" + framework}]}
})
export function Command({docsContext}: {docsContext: ContextController}) {
  const [tree, setTree] = createSignal<ContentTree>()
  onSettled(() => commands.subscribe(docsContext, setTree))
  return <output>{tree()?.blocks.flatMap(block => block.type === "codeBlock" ? [block.value] : []).join("\n")}</output>
}
export function Choice({docsContext, field}: {docsContext: ContextController; field: string}) {
  const [value, setValue] = createSignal(docsContext.get(field))
  onSettled(() => docsContext.subscribe(field, next => setValue(() => next)))
  return <label>{field}<select value={String(value())} onChange={e => docsContext.set(field, e.currentTarget.value)}>
    <For each={docsContext.options(field)?.map(String)}>{item => <option value={item}>{item}</option>}</For>
  </select></label>
}

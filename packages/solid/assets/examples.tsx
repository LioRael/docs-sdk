import { createSignal } from "solid-js"
import { render, type JSX } from "@solidjs/web"
import { Collapsible, CollapsibleTrigger, CollapsiblePanel } from "@ui-sdk/solid/collapsible"
import examples from "virtual:docs-examples"
import { fill, readClientLabels } from "./labels.ts"

type Example = () => JSX.Element
type Loader = () => Promise<{ default: Example }>

function Playground(props: { name: string; load: Loader }) {
  const labels = readClientLabels()
  const [example, setExample] = createSignal<Example>()
  const [error, setError] = createSignal(false)
  let pending: Promise<void> | undefined
  function open(opened: boolean) {
    if (!opened || pending || example()) return
    setError(false)
    pending = props.load().then(module => { setExample(() => module.default) }).catch(() => { setError(true) })
      .finally(() => { pending = undefined })
  }
  return <Collapsible onOpenChange={open}>
    <CollapsibleTrigger aria-label={fill(labels.runExampleNamed, { name: props.name })}>{labels.runExample}</CollapsibleTrigger>
    <CollapsiblePanel>
      <div class="example-body" aria-live="polite">
        {(() => {
          const Component = example()
          if (Component) return <Component />
          return error() ? labels.exampleFailed : labels.exampleLoading
        })()}
      </div>
    </CollapsiblePanel>
  </Collapsible>
}

export function mount() {
  for (const element of document.querySelectorAll<HTMLElement>("[data-docs-example]")) {
    const file = element.dataset.docsExample
    const name = element.dataset.docsExampleName
    if (!file || !name) continue
    const load = Object.hasOwn(examples, file) ? examples[file] : undefined
    if (load) render(() => <Playground name={name} load={load} />, element)
  }
}


import { createSignal } from "solid-js"
import { render, type JSX } from "@solidjs/web"
import { Collapsible, CollapsibleTrigger, CollapsiblePanel } from "@ui-sdk/solid/collapsible"

type Example = () => JSX.Element
type Loader = () => Promise<{ default: Example }>
const examples = import.meta.glob<{ default: Example }>("./*-example.tsx")

function Playground(props: { name: string; load: Loader }) {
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
    <CollapsibleTrigger aria-label={`Run ${props.name} example`}>Run example</CollapsibleTrigger>
    <CollapsiblePanel>
      <div class="example-body" aria-live="polite">
        {(() => {
          const Component = example()
          if (Component) return <Component />
          return error() ? "Example could not load. Close and reopen to retry." : "Loading example…"
        })()}
      </div>
    </CollapsiblePanel>
  </Collapsible>
}

async function mount() {
  if (["localhost", "127.0.0.1"].includes(location.hostname)
    && new URLSearchParams(location.search).get("agent") === "1") {
    const { createAgent } = await import("@ui-sdk/solid/agent")
    const agent = createAgent({ allow: ({ component }) => component === "collapsible" })
    Object.defineProperty(window, "docsExamples", { value: agent })
  }
  for (const element of document.querySelectorAll<HTMLElement>("[data-docs-example]")) {
    const file = element.dataset.docsExample
    const name = element.dataset.docsExampleName
    if (!file || !name) continue
    const load = examples["./" + file.slice("site/".length)]
    if (load) render(() => <Playground name={name} load={load} />, element)
  }
}

void mount()

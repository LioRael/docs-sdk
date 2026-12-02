import { createComponent, createSignal, For } from "solid-js"
import type { JSX } from "@solidjs/web"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@ui-sdk/solid/command"
import type { SearchResult } from "@docs-sdk-dev/core/reader"

type SectionHit = Pick<SearchResult, "route" | "title" | "heading" | "subheading" | "snippet">

export function SectionSearch(props: {
  search(text: string): Promise<readonly SectionHit[]>
  navigate(route: string): void
  label: string
  initialQuery?: string
  inputRef?(input: HTMLInputElement): void
  placeholder?: string
  empty(query: string): string
  loading?: string
  failure: string
  renderInput?(input: JSX.Element, query: () => string, clear: () => void): JSX.Element
  renderFooter?(query: () => string, refresh: () => void): JSX.Element
  listClass?: string
  emptyClass?: string
  renderResult?(hit: SectionHit): JSX.Element
}) {
  const [hits, setHits] = createSignal<readonly SectionHit[]>([])
  const initial = props.initialQuery ?? ""
  const [text, setText] = createSignal(initial)
  const [pending, setPending] = createSignal(false)
  const [failed, setFailed] = createSignal(false)
  let revision = 0
  async function query(text: string) {
    const request = ++revision
    setText(text)
    setPending(!!text.trim())
    setFailed(false)
    setHits([])
    if (!text.trim()) return
    try {
      const found = await props.search(text)
      if (request === revision) setHits(found)
    } catch {
      if (request === revision) setFailed(true)
    } finally {
      if (request === revision) setPending(false)
    }
  }
  if (initial) queueMicrotask(() => { if (revision === 0) void query(initial) })
  return createComponent(Command, {
    filter: false, get query() { return text() }, onQueryChange: query, onAction: route => props.navigate(route),
    get children() {
      const input = createComponent(CommandInput, {
        get "aria-label"() { return props.label }, get placeholder() { return props.placeholder }, ref: props.inputRef,
      })
      return [
        props.renderInput ? props.renderInput(input, text, () => void query("")) : input,
        createComponent(CommandEmpty, {
          class: props.emptyClass,
          children: state => failed() ? props.failure : pending() && props.loading ? props.loading : props.empty(state.query),
        }),
        createComponent(CommandList, { class: props.listClass, get children() {
          return For({ get each() { return hits() }, children(hit) {
            const label = [hit.title, hit.heading, hit.subheading].filter(Boolean).join(" › ")
            return createComponent(CommandItem, { value: hit.route, label, get children() { return props.renderResult?.(hit) ?? label } })
          } })
        } }),
        props.renderFooter?.(text, () => void query(text())),
      ]
    },
  })
}

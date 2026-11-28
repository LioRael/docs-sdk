import type { SearchResult } from "./search-index.ts"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@ui-sdk/solid/command"
import { Dialog, DialogBackdrop, DialogContent, DialogShortcut, DialogTitle, DialogTrigger } from "@ui-sdk/solid/dialog"
import { render } from "@solidjs/web"
import { createSignal, For } from "solid-js"
import { fill, readClientLabels } from "./labels.ts"

function Search(props: { context: Record<string, string>; baseUrl: string }) {
  const labels = readClientLabels()
  const [open, setOpen] = createSignal(false)
  const [results, setResults] = createSignal<SearchResult[]>([])
  const [failed, setFailed] = createSignal(false)
  let latest = ""
  async function query(text: string) {
    latest = text
    setFailed(false)
    if (!text.trim()) {
      setResults([])
      return
    }
    try {
      const { search } = await import("./search-index.ts")
      const found = await search(text, props.context, props.baseUrl)
      if (latest === text) setResults(found)
    } catch {
      if (latest === text) setFailed(true)
    }
  }
  return (
    <Dialog open={open()} onOpenChange={next => setOpen(next)}>
      <DialogTrigger shortcut="mod+k">
        {labels.search}
        <DialogShortcut />
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{labels.searchTitle}</DialogTitle>
        <Command filter={false} onQueryChange={query} onAction={route => {
          setOpen(false)
          location.assign(route)
        }}>
          <CommandInput aria-label={labels.searchQuery} placeholder={labels.searchPlaceholder} />
          <CommandEmpty>
            {state => failed() ? labels.searchFailed
              : state.query.trim() ? fill(labels.searchNoResults, { query: state.query }) : labels.searchHint}
          </CommandEmpty>
          <CommandList>
            <For each={results()}>
              {result => (
                <CommandItem value={result.route} label={[result.title, result.heading, result.subheading].filter(Boolean).join(" ")}>
                  <span data-search="title">{[result.title, result.heading, result.subheading].filter(Boolean).join(" › ")}</span>
                  <span data-search="snippet">{result.snippet}</span>
                </CommandItem>
              )}
            </For>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}

export function mountSearch(container: HTMLElement) {
  const context = JSON.parse(container.dataset.docsContext ?? "{}") as Record<string, string>
  const baseUrl = container.dataset.docsSearchIndex ?? "/search/all/"
  // Pages without a locale edition, such as guides, still have a language; search in it.
  if (!context.locale && document.documentElement.lang) context.locale = document.documentElement.lang
  container.replaceChildren()
  render(() => <Search context={context} baseUrl={baseUrl} />, container)
}

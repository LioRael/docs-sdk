import { closestSubheading, queryTerms } from "@docs-sdk-dev/core/reader"
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@ui-sdk/solid/command"
import { Dialog, DialogBackdrop, DialogContent, DialogShortcut, DialogTitle, DialogTrigger } from "@ui-sdk/solid/dialog"
import { render } from "@solidjs/web"
import { createStaticSearchClient, type StaticSearchClient } from "@zbsearch/static"
import { createSignal, For } from "solid-js"
import { fill, readClientLabels } from "./labels.ts"

/** What a search record stores for a result; the index is built from these (see searchFiles). */
type Hit = { title: string; heading?: string; route: string; snippet: string; context: Partial<{ [key: string]: string }>;
  subheadings?: { anchor: string; text: string }[] }
type SearchResult = { title: string; heading?: string; subheading?: string; route: string; snippet: string }

// As in Lenso Docs, the search box reads a static, sharded index: the dictionary first, then only the shards a query
// needs. Titles count most, then headings; body text least.
const fields = ["title", "heading", "segmentedLabels", "subheadingText", "description", "text"]
const boost = { title: 4, heading: 3, segmentedLabels: 3, subheadingText: 2, description: 2 }
let baseUrl = "/search/all/"
let client: Promise<StaticSearchClient> | undefined
const load = () => client ??= (async () => {
  const searcher = createStaticSearchClient({ baseUrl })
  await searcher.preload()
  return searcher
})()
/** Editions agree when every dimension the record has matches the page's; a page without editions matches any. */
const compatible = (record: Hit["context"], context: { [key: string]: string }) =>
  Object.entries(context).every(([key, value]) => !(key in record) || record[key] === value)

function Search(props: { context: Record<string, string>; initiallyOpen: boolean }) {
  const labels = readClientLabels()
  const [open, setOpen] = createSignal(props.initiallyOpen)
  const [results, setResults] = createSignal<SearchResult[]>([])
  const [failed, setFailed] = createSignal(false)
  let latest = ""
  async function query(text: string) {
    latest = text
    if (!text.trim()) {
      setResults([])
      return
    }
    try {
      // The words that carry the question, as agent search ranks them: "how do I" and "the" do not count.
      const term = queryTerms(text, props.context.locale).join(" ")
      const hits = (await (await load()).search<Hit>({ term, properties: fields, boost, limit: 40 })).hits
      const found = hits.map(hit => hit.document).filter(record => compatible(record.context, props.context)).slice(0, 8)
        .map((record): SearchResult => {
          const subheading = closestSubheading(record.subheadings, text, props.context.locale)
          return { title: record.title, ...(record.heading ? { heading: record.heading } : {}), snippet: record.snippet,
            ...(subheading ? { route: `${record.route.split("#")[0]}#${subheading.anchor}`, subheading: subheading.text } : { route: record.route }) }
        })
      if (latest === text) setResults(found)
    } catch {
      client = undefined
      setFailed(true)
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

export function mountSearch(container: HTMLElement, initiallyOpen = true) {
  const context = JSON.parse(container.dataset.docsContext ?? "{}") as Record<string, string>
  baseUrl = container.dataset.docsSearchIndex ?? "/search/all/"
  // Pages without a locale edition, such as guides, still have a language; search in it.
  if (!context.locale && document.documentElement.lang) context.locale = document.documentElement.lang
  container.replaceChildren()
  render(() => <Search context={context} initiallyOpen={initiallyOpen} />, container)
  void load().catch(() => undefined)
}

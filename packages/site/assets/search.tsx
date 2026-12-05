import { scoped, pageContext } from "./package-manager.ts"
import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import type { Marked, SearchFilterControls, SearchLanguage } from "./search-command.tsx"
import { SearchIcon, SearchTriggerContent } from "./search-trigger.tsx"
import type { SearchFilters } from "./search-index.ts"
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/solid/dialog"
import { Toggle } from "@ui-sdk/solid/toggle"
import { render } from "@solidjs/web"
import { createSignal, flush, onCleanup, Show, untrack } from "solid-js"
import { fill, readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"
import { searchShortcut } from "@docs-sdk-dev/web/search-contract"

let commandModule: Promise<typeof import("./search-command.tsx")> | undefined
const loadCommand = () =>
  (commandModule ??= import("./search-command.tsx").catch((error) => {
    commandModule = undefined
    throw error
  }))

// Held once loaded, so a reset never loads the index only to empty it.
let searchIndex: typeof import("./search-index.ts") | undefined
const loadIndex = async () => (searchIndex = await import("./search-index.ts"))
type SearchCommand = {
  SearchLanguage: typeof SearchLanguage
  SearchFilterControls: typeof SearchFilterControls
  Marked: typeof Marked
}

type SearchDraft = {
  query: string
  start: number | null
  end: number | null
  direction: "forward" | "backward" | "none" | null
}

function Search(props: {
  context: Record<string, string>
  localeDimension: string
  baseUrl: string
  locales: string[]
  scope?: string
  product?: string
  productTitle?: string
  navigate: (route: string, context?: Record<string, string>) => void
  command?: SearchCommand
  draft?: SearchDraft
  onMount: (close: () => void) => void
}) {
  const labels = readClientLabels()
  const [open, setOpen] = createSignal(false)
  // The query and language the shown results answer, for marking their words.
  const [query, setQuery] = createSignal("")
  const [queryLocale, setQueryLocale] = createSignal<string>()
  const [filters, setFilters] = createSignal<SearchFilters>()
  const [section, setSection] = createSignal<string>()
  const [tags, setTags] = createSignal<string[]>([])
  const filterable = () =>
    !!filters() && (filters()!.sections.length > 1 || filters()!.tags.length > 0)
  const [contextOnly, setContextOnly] = createSignal(false)
  const [productOnly, setProductOnly] = createSignal(true)
  const [selectedLocale, setSelectedLocale] = createSignal<string>()
  const locale = () => selectedLocale() ?? props.context[props.localeDimension]
  const [command, setCommand] = createSignal(untrack(() => props.command))
  let loading = false
  let preparation = new AbortController()
  onCleanup(() => preparation.abort())

  function prepareCommand() {
    if (commandModule) return
    const signal = preparation.signal
    void import("@docs-sdk-dev/web/internal/resource-scheduler")
      .then(({ scheduleResourceOperation }) => {
        if (signal.aborted || commandModule) return
        return scheduleResourceOperation(
          document,
          { key: "site:search-command", bytes: 48 * 1024, reason: "intent", signal },
          loadCommand,
        )
      })
      .catch(() => {})
  }

  function changeOpen(next: boolean) {
    setOpen(next)
    if (next && !command() && !loading) {
      loading = true
      void loadCommand()
        .then(setCommand, () => {})
        .finally(() => {
          loading = false
        })
    }
  }
  const resetOnNavigation = () => {
    preparation.abort()
    preparation = new AbortController()
    changeOpen(false)
    setSelectedLocale(undefined)
    setProductOnly(true)
    setSection(undefined)
    setTags([])
  }
  untrack(() => props.onMount(resetOnNavigation))
  const preset = document.documentElement.dataset.docsPreset
  const fumadocs = preset === "fumadocs"
  const uiSdk = preset === "default"
  const closeFromInput = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    changeOpen(false)
  }
  async function searchPublication(text: string, signal: AbortSignal) {
    const language = locale()
    setQuery(text)
    setQueryLocale(language)
    const context = {
      ...props.context,
      ...pageContext(),
      ...(language && { [props.localeDimension]: language }),
    }
    const baseUrl =
      scoped && !selectedLocale()
        ? new URL("../all/", new URL(props.baseUrl, document.baseURI)).pathname
        : language &&
            !props.baseUrl.endsWith("/" + encodeURIComponent(language) + "/") &&
            props.locales.includes(language)
          ? new URL(`../${encodeURIComponent(language)}/`, new URL(props.baseUrl, document.baseURI))
              .pathname
          : props.baseUrl
    const index = await loadIndex()
    signal.throwIfAborted()
    const results = await index.search(
      text,
      context,
      baseUrl,
      {
        acceptRoute: scoped?.searchFilter(context),
        ...(contextOnly() && props.scope ? { scope: props.scope } : {}),
        product: productOnly() ? props.product : undefined,
        section: section(),
        tags: tags(),
      },
      signal,
      props.localeDimension,
    )
    // The index's filters arrive with its manifest, which the query has just read.
    const filters = await index.searchFilters(baseUrl)
    signal.throwIfAborted()
    setFilters(filters)
    return results
  }

  return (
    <Dialog open={open()} onOpenChange={changeOpen}>
      <DialogTrigger
        shortcut={searchShortcut}
        onPointerEnter={prepareCommand}
        onFocus={prepareCommand}
        class={fumadocs ? "search-trigger" : undefined}
        aria-label={fumadocs || uiSdk ? labels.search : undefined}
      >
        <SearchTriggerContent search={labels.search} searchDocs={labels.searchDocs} preset={preset}>
          {fumadocs ? (
            <DialogShortcut class="shortcut" aria-hidden="true">
              {({ text }) =>
                text && (
                  <>
                    <kbd>{text.slice(0, -1).replace(/\+$/, "")}</kbd>
                    <kbd>{text.at(-1)}</kbd>
                  </>
                )
              }
            </DialogShortcut>
          ) : (
            <DialogShortcut />
          )}
        </SearchTriggerContent>
      </DialogTrigger>
      <DialogBackdrop
        class={fumadocs ? "search-backdrop" : uiSdk ? "ui-search-backdrop" : undefined}
      />
      <DialogContent
        class={fumadocs ? "search-dialog" : uiSdk ? "ui-search-dialog" : undefined}
        initialFocus="[data-slot='command-input']"
      >
        {!fumadocs && <DialogTitle>{labels.searchTitle}</DialogTitle>}
        {uiSdk && (
          <DialogClose class="ui-search-close" aria-label={labels.closeSearch}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </DialogClose>
        )}
        <SectionSearch
          label={labels.searchQuery}
          placeholder={fumadocs ? labels.search : labels.searchPlaceholder}
          initialQuery={props.draft?.query}
          inputRef={(element) => {
            const draft = props.draft
            if (draft?.start != null && draft.end != null) {
              const { start, end, direction } = draft
              queueMicrotask(() => element.setSelectionRange(start, end, direction ?? undefined))
            }
            if (uiSdk) element.addEventListener("keydown", closeFromInput, { capture: true })
          }}
          loading={labels.searchLoading}
          renderInput={
            fumadocs
              ? (input, text, clear) => (
                  <div
                    class="search-heading"
                    ref={(element) => {
                      element.addEventListener(
                        "keydown",
                        (event) => {
                          if (event.key !== "Escape" || event.isComposing) return
                          event.preventDefault()
                          event.stopPropagation()
                          setOpen(false)
                        },
                        { capture: true },
                      )
                    }}
                  >
                    <DialogTitle>{labels.searchTitle}</DialogTitle>
                    <SearchIcon class="search-field-icon" />
                    {input}
                    <button
                      type="button"
                      class="search-clear"
                      aria-label={labels.clearSearch}
                      hidden={!text()}
                      onClick={(event) => {
                        clear()
                        event.currentTarget.parentElement?.querySelector("input")?.focus()
                      }}
                    >
                      <svg
                        width="16"
                        height="16"
                        viewBox="0 0 16 16"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        aria-hidden="true"
                      >
                        <path d="m3 3 10 10M13 3 3 13" />
                      </svg>
                    </button>
                    <DialogClose class="close-search" aria-label={labels.closeSearch}>
                      ×
                    </DialogClose>
                  </div>
                )
              : undefined
          }
          renderFooter={(text, refresh) => (
            <div
              class={fumadocs ? "search-footer search-filters" : "search-filters"}
              hidden={
                !(
                  props.product ||
                  props.locales.length > 1 ||
                  (fumadocs && props.scope) ||
                  filterable()
                ) ||
                (!props.product &&
                  props.locales.length < 2 &&
                  !text().trim() &&
                  !contextOnly() &&
                  !section() &&
                  !tags().length)
              }
            >
              {props.product && (
                <Toggle
                  class="docs-search-product"
                  pressed={productOnly()}
                  onPressedChange={(pressed) => {
                    setProductOnly(pressed)
                    flush()
                    refresh()
                  }}
                >
                  {props.productTitle}
                </Toggle>
              )}
              <Show when={props.locales.length > 1 && command()} keyed>
                {(module) => (
                  <module.SearchLanguage
                    locales={props.locales}
                    value={locale()}
                    label={labels.searchLanguage}
                    onChange={(value) => {
                      setSelectedLocale(value ?? undefined)
                      // Search reruns synchronously and needs the committed locale.
                      flush()
                      refresh()
                    }}
                  />
                )}
              </Show>
              {fumadocs && props.scope && (
                <Toggle
                  class="search-context-toggle"
                  pressed={contextOnly()}
                  onPressedChange={(pressed) => {
                    setContextOnly(pressed)
                    refresh()
                  }}
                >
                  {labels.searchCurrentContext}
                </Toggle>
              )}
              <Show when={filterable() && command()} keyed>
                {(module) => (
                  <module.SearchFilterControls
                    filters={filters()!}
                    section={section()}
                    tags={tags()}
                    labels={{
                      section: labels.searchSection,
                      allSections: labels.searchAllSections,
                      tags: labels.searchTags,
                    }}
                    onSectionChange={(value) => {
                      setSection(value)
                      flush()
                      refresh()
                    }}
                    onTagsChange={(value) => {
                      setTags(value)
                      flush()
                      refresh()
                    }}
                  />
                )}
              </Show>
            </div>
          )}
          listClass={fumadocs ? "search-results" : undefined}
          emptyClass={fumadocs ? "search-status" : undefined}
          empty={(query) =>
            query.trim()
              ? fill(labels.searchNoResults, { query })
              : fumadocs
                ? ""
                : labels.searchHint
          }
          failure={labels.searchFailed}
          search={searchPublication}
          navigate={(route) => {
            const context = pageContext()
            const language = selectedLocale()
            if (language) context[props.localeDimension] = language
            setOpen(false)
            props.navigate(route, context)
          }}
          renderResult={(result, model) => {
            const marked = (text: string) => (
              <Show when={command()} keyed fallback={text}>
                {(module) => <module.Marked text={text} query={query()} locale={queryLocale()} />}
              </Show>
            )
            return fumadocs ? (
              <>
                <strong data-search="title">{marked(result.title)}</strong>
                {result.heading && <span data-search="heading">{marked(model.section)}</span>}
                <span data-search="snippet">{marked(result.snippet)}</span>
              </>
            ) : uiSdk ? (
              <span data-search="result">
                <span data-search="title">
                  {marked(result.title)}
                  {result.heading && (
                    <span data-search="section">
                      {" › "}
                      {marked(model.section)}
                    </span>
                  )}
                </span>
                {result.snippet && (
                  <span data-search="snippet">
                    {" — "}
                    {marked(result.snippet)}
                  </span>
                )}
              </span>
            ) : (
              <>
                <span data-search="title">{marked(model.label)}</span>
                <span data-search="snippet">{marked(result.snippet)}</span>
              </>
            )
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

export async function mountSearch(
  container: HTMLElement,
  navigate: (route: string, context?: Record<string, string>) => void,
  eager: boolean,
  draft?: SearchDraft,
) {
  const command = eager ? await loadCommand().catch(() => undefined) : undefined
  function readContext() {
    const context = pageContext()
    const locales = JSON.parse(container.dataset.docsSearchLocales ?? "[]") as string[]
    const localeDimension = container.dataset.docsLocaleDimension ?? "locale"
    const pageLocale = context[localeDimension] ?? document.documentElement.lang
    if (pageLocale)
      context[localeDimension] ??=
        locales.length && !locales.includes(pageLocale) ? locales[0]! : pageLocale
    return {
      context,
      localeDimension,
      locales,
      baseUrl: container.dataset.docsSearchIndex ?? "/search/all/",
      scope: container.dataset.docsSearchScope,
      product: container.dataset.docsSearchProduct,
      productTitle: container.dataset.docsSearchProductTitle,
    }
  }
  const [settings, setSettings] = createSignal(readContext())
  let close = () => {}
  container.replaceChildren()
  render(
    () => (
      <Search
        context={settings().context}
        localeDimension={settings().localeDimension}
        baseUrl={settings().baseUrl}
        locales={settings().locales}
        scope={settings().scope}
        product={settings().product}
        productTitle={settings().productTitle}
        navigate={navigate}
        command={command}
        draft={draft}
        onMount={(callback) => {
          close = callback
        }}
      />
    ),
    container,
  )
  if (draft) {
    flush()
    container.querySelector<HTMLButtonElement>('button[data-slot="dialog-trigger"]')?.click()
  }
  return {
    close: () => close(),
    update: () => setSettings(readContext()),
    /** Forget loaded search indexes, which a `docs dev` rebuild may have replaced. */
    reset: () => searchIndex?.resetSearchIndex(),
  }
}

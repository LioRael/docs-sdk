import { Button } from "@ui-sdk/solid/button"
import { input } from "@ui-sdk/core/input"
import { createParts } from "@ui-sdk/solid/primitive"
import type { SiteAuthPresentation } from "@docs-sdk-dev/node/internal/site-build"
import type { Labels } from "@docs-sdk-dev/web/labels"

// The Solid Input adapter reads client-only text composition state at module initialization.
const SearchInput = createParts(input, { root: "input" }).Root

export function AccessSearch(props: {
  search: NonNullable<SiteAuthPresentation["search"]>
  labels: Labels
}) {
  return (
    <>
      <form method="get" action="/api/docs/search-page" class="docs-access-search">
        <SearchInput
          type="search"
          name="q"
          aria-label={props.labels.searchQuery}
          defaultValue={props.search.query}
          maxlength={500}
          render={(attributes) => <input {...attributes} value={props.search.query} />}
        />
        <Button type="submit">{props.labels.search}</Button>
      </form>
      {props.search.results.length > 0 ? (
        <ol class="docs-access-results">
          {props.search.results.map((result) => (
            <li>
              <a href={result.route}>
                {result.title}
                {result.heading && <> · {result.heading}</>}
              </a>
              <p>{result.snippet}</p>
            </li>
          ))}
        </ol>
      ) : (
        props.search.query && (
          <p>{props.labels.searchNoResults.replace("{query}", props.search.query)}</p>
        )
      )}
    </>
  )
}

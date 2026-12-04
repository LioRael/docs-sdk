# @docs-sdk-dev/reader/search

## Exports

Import from `@docs-sdk-dev/reader/search`. Inspect the installed entry’s TypeScript declarations for full signatures.

### SearchEntry

One section edition in the search index. Terms are weighted counts; headings and titles count more than body text.

### SearchIndex

### SearchQueryOptions

### SearchResult

### closestSubheading

The subheading of a result that shares the most words with a query, as search results point at it: whole words
count fully, and indexed words starting with a query word of four or more letters count half. None if nothing is shared.

### createSearch

BM25 ranking over section editions (k1 1.2, b 0.75), filtered to editions compatible with the context. A query
ranks with its `queryTerms`, so function words of its locale's language do not count. Prefix matches stand in for
stemming. Ties break by section ID so results are stable.

### matchedRanges

Where a query's words appear in a displayed text, as sorted, non-overlapping `[start, end)` offsets, for highlighting
a result. Words match as ranking matches them: function words do not count, camelCase parts match on their own, and
a query word of four or more letters marks the start of a longer word it prefixes ("valid" in "validation").

### queryTerms

The words of a query that carry its meaning: its tokens without the function words of its language. The language
is the locale's (`fr-CA` uses `fr`); without a locale it is English, the interface's default, and a language
without a built-in list keeps every word. A query of only function words keeps them all, so it still finds something.

### segmentSearchText

Insert word boundaries for CJK prose before either search engine builds or queries its index.

### splitSearchIndex

One index per locale for sites with two or more: a locale's index keeps its own entries and those without a locale,
which are exactly the entries a search in that locale can return. Empty for sites with fewer locales.

### tokenize

Lowercase words of letters and digits in any script. camelCase identifiers also yield their parts, so
`defaultOpen` matches both "defaultopen" and "open". Single CJK characters remain searchable.

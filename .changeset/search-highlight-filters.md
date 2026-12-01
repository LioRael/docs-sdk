---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/cli": minor
---

Mark matched query words in site search results with `<mark>`, using the ranking's rules (function words, camelCase parts, prefixes of four or more letters), through the new Core `matchedRanges`. Let readers narrow site search results by top-level section and by page `tags` frontmatter. The filters ride in the static index manifest, so they add no request, and sites without tags store none. `search.json`, `docs search` and `docs eval` are unchanged.

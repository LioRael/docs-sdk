---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/node": minor
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/react": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/web": minor
---

Keep component behavior and visual styling separate. Standalone document components no longer set the visual layout of the tab indicator or embedded panel. Use Site's `site.theme.cssMode: "none"` to render the same document and keep its controls without loading the SDK's visual theme, including styles for lazily enhanced widgets. The default Islands theme remains enabled for ordinary sites.

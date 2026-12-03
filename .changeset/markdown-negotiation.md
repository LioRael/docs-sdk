---
"@docs-sdk-dev/site": minor
---

`docs start` and `docs dev` answer a page route with its published Markdown when the request's `Accept` header names `text/markdown` at least as highly as HTML. The response names the Markdown file with `Content-Location`. Page responses vary on `Accept`, and browsers keep receiving HTML.

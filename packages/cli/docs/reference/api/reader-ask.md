# @docs-sdk-dev/reader/ask

## Exports

Import from `@docs-sdk-dev/reader/ask`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AskHandlerOptions

### AskInput

### AskResponse

What the handler returns for a question: the answer and the sections it was given.

### AskSource

A section the answer may draw on, in ranked order.

### createAskHandler

A fetch-style handler for the Ask AI plugin. It accepts `POST { question, context? }`, finds the best-matching
sections with the publication's search index, reads their Markdown, and returns `{ answer, sources }`. The model
call is yours: Docs SDK does not choose a provider or hold a key. Mount it at the `endpoint` given to `askAiTheme`.

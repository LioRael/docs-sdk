# @docs-sdk-dev/site/plugins/ask-ai

## Exports

Import from `@docs-sdk-dev/site/plugins/ask-ai`. Inspect the installed entry’s TypeScript declarations for full signatures.

### askAi

An Ask AI button in the corner of every page that opens a dialog for questions about the documentation. The default
theme has none; compose this into a project theme and serve its endpoint:
`defineTheme({ extends: askAiTheme({ endpoint: "/api/ask" }) })`. The button stays hidden until the Site client
runs, and the markup is the same on every page of a language, so soft navigation keeps working.

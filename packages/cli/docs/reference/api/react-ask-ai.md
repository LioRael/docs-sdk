# @docs-sdk-dev/react/ask-ai

## Exports

Import from `@docs-sdk-dev/react/ask-ai`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AskAiOptions

### askAiTheme

An Ask AI button in the corner of every page that opens a dialog for questions about the documentation, with the
same markup and stylesheet as the Site plugin: `defineTheme({ extends: askAiTheme({ endpoint: "/api/ask" }) })`.
Each question carries the page's edition, such as its language. The button stays hidden until scripts run.

# @docs-sdk-dev/web/ask-ai

## Exports

Import from `@docs-sdk-dev/web/ask-ai`. Inspect the installed entry’s TypeScript declarations for full signatures.

### AskAiClientOptions

### mountAskAi

Wire the Ask AI dialog that an Ask AI theme plugin renders: show its button, send each question with the page's
reading context to the theme's endpoint, and show the plain-text answer with links to its sources. A new question,
closing the dialog or leaving the page cancels the pending request.

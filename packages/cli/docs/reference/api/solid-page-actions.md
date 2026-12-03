# @docs-sdk-dev/solid/page-actions

## Exports

Import from `@docs-sdk-dev/solid/page-actions`. Inspect the installed entry’s TypeScript declarations for full signatures.

### PageActionsOptions

### pageActionsTheme

Page actions under each page's title: Copy page copies its published Markdown, and Open in ChatGPT or Claude asks
that assistant to read it. The default theme offers none; compose this into a project theme to offer them:
`defineTheme({ extends: pageActionsTheme({ url: "https://docs.example.org" }) })`. A page with access rules offers
no actions, so its address never reaches an assistant.

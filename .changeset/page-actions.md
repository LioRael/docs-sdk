---
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/site": minor
---

Page actions are available as an opt-in theme plugin. Compose `pageActionsTheme` from `@docs-sdk-dev/solid/page-actions` into a project theme, and import its stylesheet. Each page then offers Copy page, which copies the published Markdown, and Open in ChatGPT or Claude, which asks the assistant to read it from the site's URL. The default theme offers none. Enabled actions appear below the article title by default. Set `placement: "outline"` to add them to the default Site theme’s existing desktop outline actions. Pages with access rules offer no actions. A theme that overrides only `ArticleHeader` now keeps soft navigation. Native hosts can use `pageActions` and `copyPageMarkdown` from `@docs-sdk-dev/web/page-actions`.

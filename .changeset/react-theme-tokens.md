---
"@docs-sdk-dev/react": minor
"create-docs-sdk": patch
---

`DocsPage` now writes the `tokens` of the theme passed to it, so a composed theme such as one with brand colors changes React and Next.js pages without editing the root layout. Keep `themeTokenStyles(resolveTheme())` in the layout for the defaults. Pass host settings as `themeConfig` to keep them above the theme's tokens, or `themeConfig={false}` when the layout already writes the theme's tokens. The Next.js and React starters no longer pass theme tokens to the layout.

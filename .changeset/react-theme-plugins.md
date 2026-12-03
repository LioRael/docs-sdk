---
"@docs-sdk-dev/react": minor
"@docs-sdk-dev/web": minor
"@docs-sdk-dev/solid": patch
"@docs-sdk-dev/site": patch
---

Add the opt-in banner, page actions, image zoom and Ask AI plugins to React and Next hosts: `bannerTheme`, `pageActionsTheme`, `imageZoomTheme` and `askAiTheme` from `@docs-sdk-dev/react/banner`, `/page-actions`, `/image-zoom` and `/ask-ai`, with matching stylesheets. They take the Solid plugins' options and render the same markup. Their browser behavior and styles now live in `@docs-sdk-dev/web` (`mountBanner`, `mountImageZoom`, `mountAskAi` and the shared `banner.css`, `page-actions.css`, `image-zoom.css` and `ask-ai.css`), which the Solid plugins and Site assets now use too. `@docs-sdk-dev/react/theme` exports `composeThemes`. The default themes are unchanged.

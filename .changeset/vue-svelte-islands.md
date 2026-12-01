---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/cli": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/site": minor
---

A project component can render with Vue or Svelte: set `framework: "vue"` with a `.vue` single-file component, or `framework: "svelte"` with a Svelte 5 `.svelte` component. The site loads `@vitejs/plugin-vue` or `@sveltejs/vite-plugin-svelte` from the project only when a page uses such a component, and names the packages to install when they are missing. Islands receive the props and the compiled children, as the default slot in Vue and the `children` snippet in Svelte, and unmount on soft navigation. Each framework accepts only its own `web` files, and the web build cache records the installed compiler plugins. Sites without Vue or Svelte components ship no Vue or Svelte code.

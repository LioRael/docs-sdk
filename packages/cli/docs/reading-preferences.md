# Reading preferences

Declare shared choices in `docs.config.ts` to let readers select the instructions that apply to their project.

```ts
export default defineConfig({
  preferences: {
    runtime: { values: ["node", "browser"] },
    packageManager: { values: ["npm", "pnpm", "bun"], default: "npm" },
  },
})
```

Use `<Tabs context="runtime">` with a matching `value` on each tab. Try switching runtimes in this example.

* **node**

  In Node, open an installed documentation package with `openPackageDocs` from `@docs-sdk-dev/reader/node`.

* **browser**

  In the browser, pass a publication revision and an HTTP byte reader to `openDocs` from `@docs-sdk-dev/reader`.

The URL carries the choice as `?ctx.runtime=browser`. An internal link carries it to the next page, and sharing the URL restores it. Package manager links use `?pm=bun`. A dimension in the page's canonical route takes precedence over a reading preference. Choosing a preference does not create another document or change its identity.

Reader uses the declared defaults. Call `docs.withContext({ runtime: "browser" })` to select a value for document reads, searches and fact queries. The CLI accepts the same context through `docs context`, or reads the choices from a URL passed with `--page`.

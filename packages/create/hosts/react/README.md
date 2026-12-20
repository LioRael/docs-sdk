# {{name}}

Run `npm install` then `npm run dev`. The server recompiles edits under `content` and reloads open pages after a successful build. Run `npm run check` to validate the content. For production, run `npm run build` then `npm start`.

Use a default React component in a native `.tsx` page. Export `body` with the Content API when the page has portable semantics, then render `children` where the compiled body should appear. Static native pages render to HTML on the server. Export `interactive = true` on a page to hydrate it in the browser. The browser loads that page's module when it visits the route.

Place an image at `content/og.png` for a default social preview. Set the deployed URL as `site.url` to publish an absolute canonical URL and sitemap, and use `content/metadata.ts` for shared title, social preview, or indexing settings. The server includes resolved metadata in the initial HTML.

## Customize the document UI

Edit `site/theme.mjs` to set tokens, named regions or content renderers. The page writes the theme's tokens and uses the same theme for the hydrated document. For example, set `tokens: { colors: { accent: "#7366d9" } }` in `defineTheme` to change the accent throughout the layout.

Keep `DocsPage` for the default shell. For a custom server layout, import `Document` from `@docs-sdk-dev/react/document` and pass the compiled document to its parts. Import interactive controls from their domain entries, such as `@docs-sdk-dev/react/search` and `@docs-sdk-dev/react/content/client`.

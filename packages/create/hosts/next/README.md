# {{name}}

Place an image at `content/og.png` for a default social preview. Set the deployed URL as `site.url` to publish an absolute canonical URL and sitemap, and use `content/metadata.ts` for shared title, social preview, or indexing settings. The starter maps the resolved metadata to App Router and serves it in the initial HTML.

Run `npm install` then `npm run dev`. Open the URL printed by Next and edit content under `content/pages`. The dev server recompiles and discovers pages as files change, and open pages update in place through `DocsDevRefresh` in `app/layout.js`. Run `npm run check` to validate the content.

`npm run build` compiles the documentation and runs the Next production build. `npm start` serves it. The App Router owns routing and caching. The starter includes search, portable Markdown at `/api/markdown/guide/introduction` and scoped Agent context at `/api/agent/guide/introduction?section=body`. Keep request-authorized content in a separate publication and call the private loader from a dynamic route.

Use a default React component in a native `.tsx` page. Export `body` to publish semantic content and render `children` to place it in the native page. Add `"use client"` to components that use browser interactions. Keep custom `Layout` exports as Server Components so they can call the theme's region functions.

## Customize the document UI

Edit `site/theme.mjs` to set tokens, named regions or content renderers. The App Router layout uses its tokens for the initial HTML, and the server document uses the same theme to render its regions. For example, set `tokens: { colors: { accent: "#7366d9" } }` in `defineTheme` to change the accent throughout the layout.

Keep `DocsPage` for the default shell. For a custom server layout, import `Document` from `@docs-sdk-dev/react/document` and pass the compiled document to its parts. Import interactive controls from their domain entries, such as `@docs-sdk-dev/react/search` and `@docs-sdk-dev/react/content/client`.

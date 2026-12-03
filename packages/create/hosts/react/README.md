# {{name}}

Run `npm install` then `npm run dev`. The server recompiles edits under `content/pages` and reloads open pages after a successful build. Run `npm run check` to validate the content. For production, run `npm run build` then `npm start`.

Use a default React component in a native `.tsx` page. Export `body` with the Content API when the page has portable semantics, then render `children` where the compiled body should appear. Static native pages render to HTML on the server. Export `interactive = true` on a page to hydrate it in the browser. The browser loads that page's module when it visits the route.

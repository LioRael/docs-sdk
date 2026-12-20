# Resource catalogue starter

A Docs SDK + Next.js directory. Each project lives in one Markdown file.
The same file supplies its detail page, catalogue entry, and README listing.

## Run locally

Use Node.js 24.11+ on the 24 line, or Node.js 26 and later.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000/resources`. Set the site title, category labels,
and framework options in `catalogue.config.mjs`. Copy this entire directory
(including its dotfiles) to a separate repository to use it. Restart the
dev command after adding or editing a resource to rebuild the publication.
For production, use `npm run build` and `npm start`; URL filters use a Next.js
server, not a static export.

## Add a resource

Follow [the one-file contribution guide](CONTRIBUTING.md). Maintainers can
regenerate the list with `npm run catalogue:readme`; the included GitHub
Actions workflow does this on `main` after validation, if the
repository allows the workflow to push to it. It never writes from pull requests.
If branch rules prohibit bot pushes, keep the validation job and run the
generator in a maintainer PR instead. Do not give the workflow bypass privileges.

<!-- catalogue:start -->

## Libraries

- [Ark UI](https://ark-ui.com/) — Headless building blocks for accessible interfaces. (React, Solid, Vue)
- [Radix Primitives](https://www.radix-ui.com/primitives) — Accessible React primitives for building design systems. (React)

## Tools

- [Browser DevTools](https://developer.chrome.com/docs/devtools/) — Inspect and debug web pages directly in the browser.

<!-- catalogue:end -->

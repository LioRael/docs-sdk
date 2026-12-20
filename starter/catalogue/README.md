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

## Choose dimensions

Edit `dimensions` in `catalogue.config.mjs`. Remove `category` or
`framework` to remove its picker and stop requiring or validating its
corresponding Markdown field. Use `dimensions = {}` for a plain list with
just `id`, `title`, `description`, and `website`.

For a custom dimension, give it a picker label, a Markdown field, and the
allowed value IDs with display labels. For example, a programming-language
directory might use:

```js
export const dimensions = {
  language: {
    label: "Language",
    field: "languages",
    multiple: true,
    values: { go: "Go", rust: "Rust" },
  },
}
export const groupBy = null
```

Set `required: true` to require the field. Use `multiple: true` for a list
such as `languages: [go, rust]`; otherwise use a single value. Set
`groupBy` to a single-value dimension for headings, or `null` for an
alphabetical list. If the configured group dimension is removed, the site
and README both fall back to the flat list. Update the sample in
[CONTRIBUTING.md](CONTRIBUTING.md) to match your chosen fields.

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

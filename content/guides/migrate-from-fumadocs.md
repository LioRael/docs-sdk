`docs migrate fumadocs` reads a Fumadocs content folder and plans its move to Docs SDK without writing anything:

```sh
bun run docs migrate fumadocs content/docs --scope docs
```

## The plan

The plan lists:

- **Pages** in the order Fumadocs shows them, from each folder's `meta.json`, with section separators, `...rest` and excluded items. Each page gets a scope, ID, title, its old URL and its new route.
- **Redirects** for every URL that moves, such as `/docs` to `/docs/index/`.
- **Diagnostics** with file and line for anything that cannot carry over: MDX elements without a projection, such as `<Cards>`, imports and expressions, frontmatter beyond `title` and `description`, and links that must name the source file, with the target to use.

MDX is checked with the same rule the compiler uses, so a page the plan calls ready will compile. Imports of only built-in Fumadocs UI elements are removed for you.

## Write the pages

```sh
bun run docs migrate fumadocs content/docs --write content/migrated
```

This writes the ready pages, without frontmatter and with links fixed, and a `pages.ts` to spread into the project's `pages`. Pages with errors are skipped, along with the pages that link to them, and the result says why for each. The folder is written in one step into a path that must not exist yet, so a failure leaves nothing behind.

Add the `redirects` from the plan to the project, then build: old URLs keep working, and `docs impact` lists any that would not.

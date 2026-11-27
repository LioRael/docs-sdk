# A Fumadocs help portal

Run from the repository root.

```sh
bun install --frozen-lockfile
bun run build:packages
node --import tsx examples/fumadocs/src/help.ts
```

The example loads an existing FAQ as a Fumadocs static source. Fumadocs chooses the URL and builds the navigation tree. The help view uses the page returned by the loader, adds a support footer with Docs SDK and produces a detached release note. Pass a Markdown file path as the last argument to try another FAQ.

The integration test runs the installed loader, follows the generated route and checks that a later source edit updates live help while the previously detached content retains its original wording. The default Docs Site is optional.

[Fumadocs Loader API](https://fumadocs.dev/docs/headless/source-api)

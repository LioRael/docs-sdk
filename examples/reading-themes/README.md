# Archive and Scrub

The two independent Solid theme modules in this private example package accept the same public layout contract. Archive presents nearby documents as tabs on a filing drawer. Its directory and heading index use native disclosures. Scrub places the article above a chapter console. Its links work in static HTML. An optional UI SDK slider adds drag, keyboard and assistive input for chapter selection. Each module imports its own scoped CSS.

## Run the Site

From the repository root, install workspace dependencies and run:

```sh
bun run build:packages
bun run docs dev --root examples/reading-themes
```

Open `/guide/recovery/`. The config imports `scrub` from the package’s data-only `./config` entry. To select Archive, import `archive` from the same entry and set `site.theme` to it.

## Embed in a Solid app

From the example directory, run `bunx vite` and open `/?theme=archive`, `/?theme=scrub` or `/?theme=default` (the official UI SDK layout). The embedded app passes the same theme object to `DocsLayout`, supplies its own article and navigation, and mounts the Scrub client within its own root. The host owns routes, edition selection and the lifetime of the mount. Each Archive navigation item's route should point to its corresponding page in that host.

Run `bunx playwright test tests/reading-layouts.spec.ts` from the repository root to exercise both Site and Framework, static chapter links, directory access and keyboard chapter selection.

# Executable guides

Run from the repository root with the workspace dependencies installed.

```sh
bun run docs verify-guide content/pages/guide/publish.md --root examples/executable-guides --allow-execute --json
```

The tutorial writes a page in a private temporary project, validates and builds it, then checks the HTML and Markdown that a reader would receive. Open the guide in the example Site to read the exact same commands.

The second guide exercises the actual Solid and React versions of the Audience tabs in Chromium. Build the example before testing it, then rebuild after changing its sources.

```sh
bunx playwright install chromium
bun run docs build --root examples/executable-guides
bun run docs verify-guide behavior.md --root examples/executable-guides --allow-execute --json
```

Inspect the checks under each entry in `steps[0].variants`. To see a failure, change just the React example to automatic activation, rebuild, then repeat the verification. The keyboard test catches the panel switching too soon.

## Record the interaction

After installing Chromium, run these commands from the repository root. Review the example before granting execution permission.

```sh
bun run docs build --root examples/executable-guides
node --import tsx examples/executable-guides/src/record.ts --allow-execute
```

The recorder opens the local preview and replays the actions in `behavior.md` against both mounted components. It pauses between inputs so viewers can see focus move before the panel changes. It prints a fresh directory under the example’s ignored `.docs-sdk/` containing `solid.webm` and `react.webm`. A failed check discards the pair. The recorder runs separately from the published site.

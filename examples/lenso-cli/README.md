# Run Docs SDK through Lenso CLI

An existing Lenso project can expose `lenso docs init`, `lenso docs build` and `lenso docs dev` by installing the Docs SDK CLI extension. The extension runs the project's three named Node scripts. Those scripts use the same installed `docs` executable as a standalone project.

Use Node 22.12 or later, a release of `@docs-sdk-dev/cli` containing `lenso/extension.toml`, the matching Site package and a Lenso host with native process handlers. This example was checked with Lenso 1.1.2. Copy the `docs:*` scripts and dependencies from [the example package](project/package.json) into the host project. Add the installation and its three literal process grants from [lenso.toml](project/lenso.toml) to the project's Lenso configuration. Install the project packages before invoking the extension.

```sh
lenso --offline docs init
lenso --offline --locked docs build
lenso --offline --locked docs dev
```

Initialization creates a documentation project under `docs/`. It requires a new or empty directory. The build writes `docs/dist/site` and the dev command prints its local URL. Stop the server with Ctrl-C. Edit the three scripts to select a different project directory or port. Lenso's grant permits each named script to run with the user's OS privileges, so review the scripts when adopting or updating a project.

To exercise an unreleased checkout with the actual host and locally packed npm dependencies, run `DOCS_SDK_LENSO_BIN=lenso bun run test:pack` in the SDK repository. This checks a fresh install, the second-init guard, standalone build parity, a denied process grant and a real request to the dev server.

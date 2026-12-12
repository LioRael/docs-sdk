---
dimensions: { locale: en }
description: "Select reading preferences from a local package and inspect the link before sharing it."
---

# Match a guide to a project

Run the installed CLI in the consuming project. In a workspace, keep the root and select the app with `--from`.

```sh
docs connect --from apps/store --json
docs connect https://docs-sdk.dev/framework/hosts/ --from apps/store --guide local-setup
```

The first command reads the local manifest and checks for recognized dependencies, lockfiles, TypeScript configuration and Next.js router directories. Compare `dependencies` (declared version selectors) with `installed` (resolved versions). A project with Next.js and React selects `framework=react` and `integration=next`. A workspace with several candidate frameworks may need an explicit choice.

The second command prints a link and a proposed new Markdown file as a diff. Check the path and commands before applying the diff in your editor. An existing file at the target path blocks the preview. Neither command uploads files, starts a server or writes the guide.

## Override a choice

```sh
docs connect --from apps/store --context '{"framework":"solid","packageManager":"bun"}'
docs context "render a guide" '{"framework":"react"}' --project apps/store
```

Use the second command with a built publication under the selected CLI root. Explicit choices take precedence. The link carries public preferences including `pm` and `ctx.framework`. A site applies the choices it declares. Check any existing query or fragment in a custom URL before sharing it. Dependency names, versions and file paths stay local.

In the [Playground](/playground/), select a local manifest to adapt the example without running the CLI. Applications can import `inferProjectContext` from `@docs-sdk-dev/core/project-context` and pass parsed JSON. The browser helper only sees that object. To read version-specific instructions, [resolve the installed module](/sdk/linker/).

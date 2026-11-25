# Docs SDK Starter

Requires Node 22.12+ and Bun. This workspace includes the SDK source and a locked dependency graph.

```sh
bun install --frozen-lockfile
bun run check
bun run build
bun run dev
```

The published revision is at `dist/site`. It contains the HTML site, Markdown artifacts, and `manifest.json`.

## Add a guide

Create `content/guides/deployment.md` with ordinary Markdown:

```markdown
Build the site and serve the static files.
```

Add an entry to the exported `pages` array in `content/project.ts`:

```ts
{ scope: "guide", id: "deployment", title: "Deployment", file: "content/guides/deployment.md" },
```

Build again and read the guide from the generated artifacts using the CLI:

```sh
bun run build
bun --silent run docs read '{"scope":"guide","id":"deployment","dimensions":{}}'
```

Use `@docs-sdk-dev/core/reader` for programmatic reads. The read identity includes every edition dimension. The starter's entries use an empty dimensions object.

## Reorder shared sections

Disclosure and Callout both use the component reference preset. Their shared order is bound to `content/templates/components.json`. The CLI reports the binding, legal section IDs, and the impact on each document.

Run these commands in a POSIX shell with `jq` installed:

```sh
snapshot=$(bun --silent run docs inspect components | jq -er .snapshot)
request=$(jq -cn --arg snapshot "$snapshot" '{
  schemaVersion: 1, binding: "components", expectedSnapshot: $snapshot,
  operation: {type: "section.move", section: "props", before: "examples"}
}')
plan=$(bun --silent run docs plan "$request")
printf '%s\n' "$plan" | jq '{status, validation, impact}'
plan_id=$(printf '%s\n' "$plan" | jq -er 'select(.status == "ready") | .planId')
```

Review the plan. A ready plan for the initial starter reports two changed documents and validation of Web, Markdown, and Manifest. Apply the plan, publish the new revision, and read it:

```sh
bun run docs apply "$plan_id"
bun run build
bun --silent run docs read '{"scope":"components","id":"disclosure","dimensions":{}}'
bun --silent run docs read '{"scope":"components","id":"disclosure","dimensions":{}}' props
```

Apply updates the source JSON. The following build publishes the validated order.

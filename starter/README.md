# Docs SDK Starter

Requires Bun and Node 22.18+ on the Node 22 line, 24.11+ on the Node 24 line, or 26 and later. This SDK source workspace includes a locked dependency graph and a shared component reference example. To start a Markdown site with the published packages, run `npm create docs-sdk@latest my-docs`. The published starter discovers pages under `content/` and uses the default site settings.

```sh
bun install --frozen-lockfile
bun run check
bun run dev
```

`bun run dev` builds the site, serves it at http://localhost:4173/, rebuilds on every save and updates open pages in place; a build error appears on the page with its file and line. `bun run build` publishes once. The published revision is at `dist/site`. It contains the HTML site, Markdown artifacts, and `manifest.json`.

## Add a guide

Create `content/guide/deployment.md` with ordinary Markdown. The file is the page: its folder `guide` is its section, its name `deployment` its ID, and its first heading its title. Nothing needs registering.

```markdown
---
description: Publish the built site.
---

# Deployment

Build the site and serve the static files.
```

Pages in a folder are ordered by title, or by `order` in frontmatter. To set the order, or the folder's name in the navigation, add `content/guide/_meta.json`:

```json
{ "title": "Guides", "pages": ["getting-started", "deployment"] }
```

Build again and read the guide from the generated artifacts using the CLI:

```sh
bun run build
bun --silent run docs read '{"scope":"guide","id":"deployment","dimensions":{}}'
```

Use `@docs-sdk-dev/reader` for programmatic reads. The read identity includes every edition dimension. The starter's entries use an empty dimensions object.

## Reorder shared sections

Disclosure and Callout both use the component reference preset. Their shared order is bound to `content/templates/components.json`. The CLI reports the binding, legal section IDs, and the impact on each document.

Run these commands in a POSIX shell with `jq` installed:

```sh
snapshot=$(bun --silent run docs template inspect components | jq -er .snapshot)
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

## Theme customization

The default theme works without configuration. To change the accent, add `theme: { tokens: { colors: { accent: "#7366d9" } } }` to `site` in `docs.config.ts`. Put additional CSS in `site/style.css`. For preset registration and typed Solid slots, read the [configuration reference](https://docs-sdk.dev/reference/configuration/).

## Add a reading choice to one guide

Start with a single Markdown page. When a guide needs two ways to follow the same instructions, save it as `content/guide/verify.mdx` and add a preference in frontmatter.

```mdx
---
dimensionDefinitions:
  inputMethod:
    kind: preference
    values: [keyboard, pointer]
    default: keyboard
---

# Verify a disclosure

<Tabs context="inputMethod">
  <Tab value="keyboard">Focus the button and press Enter.</Tab>
  <Tab value="pointer">Click the button.</Tab>
</Tabs>
```

Both choices use `/guide/verify/`. To share this choice across the guides, set `defaults.dimensionDefinitions` in `content/guide/_meta.json`. For a translation, add an actual edition in an `@locale=fr` folder. The logical document inherits its definitions across all editions. The [official editions guide](https://docs-sdk.dev/site/editions/) covers defaults, sparse availability and migration.

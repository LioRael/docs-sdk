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

## Choose a guide for an existing app [#adaptive]

Open [Match your project](/framework/hosts/#match-project) and choose `package.json`. The browser reads the file locally. Select the router for a Next.js app. **Apply to examples** updates the page's framework, integration and package manager where supported. **Reset** clears the local selection. Change a saved reading preference in the site's selectors.

For installed versions, use a CLI that lists `--adapt` in `docs connect --help`.

```sh
docs connect --adapt --from apps/store --json
docs connect --adapt --from apps/store --context '{"router":"app"}' --guide local-setup
```

Inspect `reading.guide` and `reading.checks`. An installed version takes priority over its declared range. A matching project can get an install command for missing packages once the package manager is known. Review the versions in your registry before running it. The requirements come from the CLI build.

- `review` means a requirement is missing, the selector is private or unsupported, or only part of a declared range works. Install the project's dependencies and check again.
- `conflict` identifies the package and required range. [Review the upgrade](/sdk/upgrade-guide/) before changing the application.
- `unmatched` means no guide fits the selected Context. Choose the host explicitly.

A local agent can request `docs.connect` with `{"from":"apps/store","adapt":true}` in a read-only profile. Its result contains the recognized version selectors and installed versions. Share the URL alone to send just the public preferences.

## Override a choice

```sh
docs connect --from apps/store --context '{"framework":"solid","packageManager":"bun"}'
docs context "render a guide" '{"framework":"react"}' --project apps/store
```

Use the second command with a built publication under the selected CLI root. Explicit choices take precedence. The link carries public preferences including `pm` and `ctx.framework`. A site applies the choices it declares. Check any existing query or fragment in a custom URL before sharing it. Dependency names, versions and file paths stay local.

In the [Playground](/playground/), select a local manifest to adapt the example without running the CLI. Applications can import `inferProjectContext` from `@docs-sdk-dev/core/project-context` and pass parsed JSON. The browser helper only sees that object. To read version-specific instructions, [resolve the installed module](/sdk/linker/).

## Match your own releases [#your-releases]

List the guides available on your site. Use `when` for a [Context condition](/sdk/context/) and `requires` for version ranges. Equally compatible guides keep their declared order.

```ts
import { adaptProject, guidePackages, projectGuideURL } from "@docs-sdk-dev/core/adaptive"
import { inferProjectContext } from "@docs-sdk-dev/core/project-context"

const guides = [
  { id: "v2", title: "Start with v2", href: "/v2/", requires: { orchard: "^2" } },
  { id: "v1", title: "Start with v1", href: "/v1/", requires: { orchard: "^1" } },
]
const manifest = { packageManager: "pnpm@10", dependencies: { orchard: "^1.4.0" } }
const profile = inferProjectContext(manifest, guidePackages(guides))
const reading = adaptProject(profile, guides)
if (reading.guide) console.log(projectGuideURL(reading.guide.href, reading.context))
```

This prints `/v1/?pm=pnpm`. Pass `{ ...profile, installed: { orchard: "2.1.0" } }` to select v2 with a resolved version. Use `compatible` to check optional packages and `install` to name exact releases for missing dependencies. The command is a suggestion. Your application decides when to display it.

In a Solid island, render `ProjectGuidePicker` from `@docs-sdk-dev/solid/project-guide` with the same `guides`. Import `@docs-sdk-dev/web/project-guide.css` alongside it. The official picker uses `docsSdkGuides()` from `@docs-sdk-dev/cli/project-guide`. Keep a portable description with the link for readers without JavaScript.

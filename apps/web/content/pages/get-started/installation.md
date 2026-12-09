---
dimensions: { locale: en }
description: "Create a documentation project or add one beside an existing application."
---

# Installation

Use Node.js 22.12 or later. In a workspace that uses another package manager, install dependencies with that manager and keep its lockfile.

## Create a site

From the directory that should contain the project, run:

```sh
npm create docs-sdk@latest handbook
cd handbook
npm install
npm run dev
```

Open the address printed in the terminal. Edit the introduction under `content/guide/` and save. Run these checks from the same directory:

```sh
npm run check
npm run build
```

For static hosting, deploy the contents of `dist/site/`. For request-time rendering with the built-in Site server, follow [Deploy a site](/site/deploy/#serve-the-site-at-request-time). The generated project records the compatible package versions and commands in its own `package.json`.

The 0.4.0 starter renders the Site with Solid 2. The source checkout additionally supports `--renderer react` and `site: { renderer: "react" }`. These options are not available in 0.4.0. To try React in a standalone Site before a release includes it, use the [matching source tarballs](/reference/compatibility/#release-behavior). To render documents within an app that owns its routes, use a [Framework host starter](/framework/hosts/) instead.

## Add docs to an existing repository

From the repository root, run the same creator with a **new or empty** destination such as `apps/handbook`. Register that directory in the existing workspace if its glob does not already cover it. Install dependencies through the workspace root and run the handbook's scripts from the handbook directory. Keep the application's existing entry point, routes and build scripts.

Move one real guide into `content/guide/`, preserve its title, then build and open its route. When moving an existing public page, add a redirect from its old address. See [deployment](/site/deploy/) before moving the rest.

## Check which instructions apply

```sh
npm ls @docs-sdk-dev/site @docs-sdk-dev/cli
```

For agent-assisted setup, install the [official Skill for your product](/agent/skills/). Use the installed package manual, README and public declarations for version-specific instructions. This website tracks the source tree, which can be ahead of the npm release. The [compatibility reference](/reference/compatibility/#release-behavior) lists what 0.4.0 includes and what is still unreleased.

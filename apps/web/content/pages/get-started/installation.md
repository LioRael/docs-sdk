---
dimensions: { locale: en }
description: "Create a standalone documentation site, select React instead of Solid, or add a Site beside an existing app."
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

Open `/guide/introduction/` at the address printed in the terminal. Edit the introduction under `content/guide/` and save. Run these checks from the same directory:

```sh
npm run check
npm run build
```

For static hosting, deploy the contents of `dist/site/`. For request-time rendering with the built-in Site server, follow [Deploy a site](/site/deploy/#serve-the-site-at-request-time). The generated project records the compatible package versions and commands in its own `package.json`.

## Create a React Site instead of Solid [#react-site]

The default Site renderer is Solid 2. If you want a React Site instead, use `--renderer react` in the first command. This option is available since 0.5.0.

```sh
npm create docs-sdk@latest handbook -- --renderer react
```

Then follow the same install and preview steps. The React starter sets `site: { renderer: "react" }` in its configuration. To render documents within an app that owns its routes, use a [Framework host starter](/framework/hosts/) instead.

## Add docs to an existing repository

From the repository root, run the same creator with a **new or empty** destination such as `apps/handbook`. Register that directory in the existing workspace if its glob does not already cover it. Install dependencies through the workspace root and run the handbook's scripts from the handbook directory. Keep the application's existing entry point, routes and build scripts.

Move one real guide into `content/guide/`, preserve its title, then build and open its route. When moving an existing public page, add a redirect from its old address. See [deployment](/site/deploy/) before moving the rest.

## Check which instructions apply

```sh
npm ls @docs-sdk-dev/site @docs-sdk-dev/cli
```

For agent-assisted setup, install the [official Skill for your product](/agent/skills/). Use the installed package manual, README and public declarations for version-specific instructions. This website tracks the source tree, which can be ahead of the npm release. The [compatibility reference](/reference/compatibility/#release-behavior) compares the released versions and the source checkout.

---
description: "Create a documentation project or add one beside an existing application."
---

# Installation

Use Node.js 22.12 or later. The commands below use npm and the published 0.3.0 starter. In a workspace that uses another package manager, install dependencies with that manager and keep its lockfile.

## Create a site

From the directory that should contain the project, run:

```sh
npm create docs-sdk@0.3.0 handbook
cd handbook
npm install
npm run dev
```

Open the address printed in the terminal. Edit the introduction under `content/pages/guide/` and save. Run these checks from the same directory:

```sh
npm run check
npm run build
```

For static hosting, deploy the contents of `dist/site/`. For request-time rendering with the built-in Site server, follow [Deploy a site](/site/deploy/#serve-the-site-at-request-time) using a distribution that supports Site SSR. The npm 0.3.0 CLI supports the static path. The generated project records the compatible package versions and commands in its own `package.json`.

## Add docs to an existing repository

From the repository root, run the same creator with a **new or empty** destination such as `apps/handbook`. Register that directory in the existing workspace if its glob does not already cover it. Install dependencies through the workspace root and run the handbook's scripts from the handbook directory. Keep the application's existing entry point, routes and build scripts.

Move one real guide into `content/pages/guide/`, preserve its title, then build and open its route. When moving an existing public page, add a redirect from its old address. See [deployment](/site/deploy/) before moving the rest.

## Check which instructions apply

```sh
npm ls @docs-sdk-dev/site @docs-sdk-dev/cli
```

For agent-assisted setup, load the [official Skill from that CLI installation](/agent/skills/). Use the README, scripts and declarations shipped with that installation. The website tracks the source tree. The [compatibility reference](/reference/compatibility/) covers the package boundaries, including the standalone Reader.

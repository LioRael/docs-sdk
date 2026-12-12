---
name: docs-site
description: Create or maintain a standalone Docs Site. Use for site setup, content and editions, navigation, themes, search, access, deployment, or moving documentation from Fumadocs, Mintlify, Docusaurus, Starlight, VitePress or Nextra.
---

# Work on a Docs Site

Start in the package that owns the docs build. Read its scripts and project instructions. For a new handbook or an existing application that needs a separate site, use [setup](references/setup.md). Keep the site's routing, content discovery, theme, and publishing on the existing Site runtime.

## Read the installed contract

Check the installed Site version in `node_modules/@docs-sdk-dev/site/package.json` and use the local `docs guide` for commands. Open `node_modules/@docs-sdk-dev/site/docs/index.md` and read only the guide for this task. If the manual is absent, as in npm 0.8.1, use the [authoring guide](https://docs-sdk.dev/content/site/authoring/index.md) when online. Confirm examples against installed declarations and CLI help, especially on older releases.

## Pick your workflow

- Create or update pages, TSX views, editions, navigation, appearance, search or social cards. Read [site authoring and maintenance](references/site.md).
- Decide whether to render statically or at request time, or stage a deployment. Read [setup](references/setup.md) and [verification](references/verification.md).
- Protect content or reuse an app's session. Follow [access control](references/access.md).
- Move a site from another documentation framework. Follow the shared [migration workflow](references/migrate.md) and only the matching source notes.

Start with prose in Markdown. Use a Template for shared structure and a Collection for record-driven pages. Compose reusable content in a Document and use a View to query and organize documents. Locate the owner of generated output with `docs explain TARGET` before editing it. Use declared Dimensions for published editions, Context for reading choices and persistence only for choices that need to survive navigation or sessions.

Use `_shared` and Include for inline reuse. Test each instance's props, state and Markdown fallback.

Check the project's existing configuration and file conventions before adding a global rule. Preserve IDs and anchors when changing appearance or navigation. Keep build-time source credentials outside browser modules. For a live example, use an existing example declaration, preserve its portable fallback and check the production route before and after activation.

Colocate a document catalog with its pages and use `query.documents` for canonical routes and visible metadata. A one-page Site can start with `content/index.md`.

For first-party UI, start with the installed UI SDK components and the Docs SDK default-theme recipes. Compose those parts for document-specific behavior and keep shared styling in Web. Site-specific views should consume the default components. Check example source file selection, copy, mobile width and both color schemes when changing a preview.

## Verify the result

Use the package's normal scripts or installed `docs check`, `docs dev` and `docs build`. Test the requested route and Markdown for each affected edition. For Node SSR, fetch a real response from `docs start` with the matching build. For protected guides, verify anonymous and authorized requests and check that the public artifact omits protected content. Record the edition, build artifact or route, and checks that actually ran.

When a guide demonstrates running code, use the runnable example as the source of its displayed snippet where the host supports it. Preserve Twoslash caret columns and any specimen whose original source bytes are verified.

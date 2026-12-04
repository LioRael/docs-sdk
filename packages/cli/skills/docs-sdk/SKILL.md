---
name: docs-sdk
description: Create, maintain, migrate or extend a Docs SDK documentation project. Use for Markdown, MDX, JSON and TS/TSX authoring, Solid or React/Next.js hosting, reviewing derived editions, or reading a Docs SDK publication.
---

# Work with Docs SDK

Start in the package that owns the documentation. Read its package manifest, lockfile, existing scripts and any project instructions. In a monorepo the consumer and documentation producer may be different packages.

## Find the contract for this installation

Use the official Skill shipped with the matching npm CLI at `node_modules/@docs-sdk-dev/cli/skills/docs-sdk/SKILL.md`. Prefer that copy when a client has a different version installed. For a fresh project, inspect the target npm tarball before setup. If an older release lacks the Skill, follow its README, local docs and public types. Identify the installed package version, including any workspace link. The CLI ships an index at `node_modules/@docs-sdk-dev/cli/docs/index.md`. Open the index and the guide that answers your task. The index and filenames can differ between releases. Under a strict package manager, look beside the resolved CLI executable or resolve the CLI entry from its owning package.

For a Reader-only or Framework-only project, verify imports against the installed package export map and declarations. Older releases may lack an entry described by the current website. Check the actual package before using it. For an empty project, use [setup](references/setup.md). A new project needs a bootstrap entry it can read before installing anything.

## Choose the smallest change

| Requested result                                                                   | Start here                                                          |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Static or server-rendered Docs Site, or a handbook beside an existing app          | [Set up a project](references/setup.md)                             |
| Write a page, add an edition, change appearance, SEO, indexing, or social previews | [Maintain a site](references/site.md)                               |
| Find missing or stale editions and confirm reviewed derived content                | [Review derived content](references/site.md#review-derived-content) |
| Render documentation inside Solid, React or Next.js                                | [Integrate a framework host](references/integration.md)             |
| Read a publication or resolve installed documentation                              | [Use the Reader or Linker](references/sdk.md)                       |
| Author or diagnose an island, example preload, or host resource manifest           | [Schedule island resources](references/islands.md)                  |
| Remember a reading choice, integrate cookie snapshots, or register an adapter      | [Persist reading choices](references/persistence.md)                |
| Protect content or reuse host sessions                                             | [Configure access control](references/access.md)                    |
| Bring in external records, generate references or share an extension               | [Connect and extend](references/extension.md)                       |
| Move a site from another documentation system                                      | [Review a migration](references/migrate.md)                         |

Keep prose in Markdown. For TypeScript content or a native TSX view, use the [site authoring workflow](references/site.md). Add a Template when multiple documents need the same generated structure. A Collection can publish documents without a Template. Locate the author-owned source with `docs explain TARGET` before changing a generated page. For moves, renames, and safe link repairs, read the preview and pass its review to apply when authorized.

## Verify the result

Use the project's scripts and installed executable. `docs dev` previews a Site. Run `docs check` and `docs build` for an authored change, then open the requested route or read its published Markdown. For retrieval, pass the requested Context explicitly, for example `docs context "render a guide" '{"framework":"react"}'`. Use the project's declared keys and values. When using MCP, prefer the configured Context or Check tool for the relevant publication. Record the selected edition and revision when the answer depends on a specific release. For a host or standalone Reader, exercise its normal entry point with the intended publication.

If a check fails or an edition cannot be resolved, use [diagnostics and verification](references/verification.md). Report the version, artifact or route you verified, and the checks that actually ran.

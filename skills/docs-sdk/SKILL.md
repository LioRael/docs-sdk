---
name: docs-sdk
description: Resolve versioned or edition-specific Docs SDK content, or compile publications, compose sources, generate references and write extensions. Skip this Skill for ordinary document lookups and Markdown edits.
---

# Choose the shortest evidence path

- **Known public page:** request `Accept: text/markdown` with explicit `ctx.*` preferences. Check the variant; no install. A route-only reader takes the pathname; preserve the full anchor for citation.
- **Unknown page:** use the narrowest `llms.txt` or local file search. Use Context only for edition or citation ambiguity. Pass the target locale (for official Chinese docs, `zh-CN`), even for English keywords. Stop on sufficient evidence. Expand only an incomplete hit with its unchanged citation.
- **Installed dependency:** use its lockfile, docs and public types. For a declared docs export, use `docs context --package NAME --export EXPORT --from DIR`. Do not guess exports or use main-branch APIs.
- **Programmatic reads:** [Reader and Linker](references/sdk.md), pinned to a trusted inventory revision. Verify one successful read and one missing lookup.
- **Generate or publish:** [Sources, Collections, Views, Templates and Extensions](references/extension.md). For writes, see [storage and evidence](references/assurance.md).

[Copyable Context and section reads](references/retrieval.md). Keep citation/revision and distinguish exact, fallback and missing. Stop when the requested evidence is verified.

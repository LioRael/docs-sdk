---
description: "See which pages, editions, sections and facts an edit affects before publishing, locally or in a pull request."
---

# Impact

`docs impact` tells you what an edit will affect before you publish it: which pages, editions, sections and facts, and which file caused each.

```sh
bun run build
# edit site/disclosure.tsx
bun run docs impact
```

## Compare facts, not files

By default `impact` compiles the current project and compares it with the last build fact by fact. Editing one response description in an OpenAPI spec reports only that operation's Responses section, not every operation the spec file defines. Facts an edit adds are reported as `added`, and edits the project picks up indirectly, such as a helper `content/project.ts` imports, are found the same way.

A new page title or route, or a page added or removed, sets `navigation`: every page lists the others, so all of them need rebuilding.

## Attribute by file

`docs impact --files` follows each edited file through the dependency map the build wrote, `dependencies.json`, to every fact whose provenance names it. Editing a component's source reports every edition of its page; editing one translation's note reports only that edition.

`impact` also falls back to this when the project does not compile, and says why. A file the map cannot place is never called harmless: a lockfile, `package.json`, `content/project.ts` or an unknown code file makes the report `conservative` and recommends rebuilding everything.

## In a pull request

`--against <dir>` compares with another build's published directory, such as the base branch's `dist/site`, with no local state:

```sh
bun run docs impact --against ../base/dist/site --format markdown
```

`--format markdown` prints a table of pages, editions, sections and causes for a job summary. Inputs the other build did not record, such as the stylesheet, are listed under `unchecked` rather than assumed current.

## Builds are reproducible

Building unchanged inputs reproduces the same revision and manifest bytes. The revision covers the site's renderer, scripts and stylesheet too, so upgrading the site package publishes a new revision even when the content is the same.

### Find consumers of a changed fact

The semantic report's `documents` list describes direct changes to published document and section data. Its `dependants` list follows `contains`, `derivedFrom`, `references` and `requires` through intermediate entities to published document editions. Each dependant names the changed fact variant or relation that reached it. The walk resolves variants in each document's context and examines both revisions so removing an edge still reports its previous consumers. Evidence-only changes remain in `evidence`.

## Compare two published builds

Run `docs diff <baseline-dir>` to compare the current `dist/site` with another published site. The operation verifies both inventories before reporting byte changes, page route moves by document identity, redirect additions/removals/retargets, semantic facts, evidence and transitive document consumers. The JSON response includes both publication digests. Supply `--baseline-pin <sha256>` and `--current-pin <sha256>` to require releases you recorded previously. This comparison reads finished builds and needs no project configuration.

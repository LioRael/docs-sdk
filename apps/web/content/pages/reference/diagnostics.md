---
dimensions: { locale: en }
description: "Locate invalid input, stale plans and missing projected content using compiler diagnostics."
---

# Diagnose a failed build

Start with the failing command and its first located error. `docs diagnostics --json` emits structured findings for an editor or agent. Preserve the code, source path, line and document identity when reporting a problem.

| Code                             | What to inspect                                                                                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_LINK_BROKEN`               | Resolve the destination as a page, redirect or public file. For a fragment, inspect the headings in the built target edition.                  |
| `DOCS_SITE_INVALID`              | Read the named configuration field and its expected type in [Site configuration](/reference/api/site-config/).                                 |
| `DOCS_ACCESS_INVALID`            | Inspect the named declaration. Check that an access definition is configured, every policy name exists and any asset URL resolves to an input. |
| `DOCS_ACCESS_DELIVERY`           | The selected output cannot safely serve restricted content. Use a matching [server publication](/site/access/#build-and-deploy).               |
| `DOCS_ACCESS_UNSUPPORTED`        | Move the rule to a supported enclosing block, section, template or asset. The compiler reports the unsafe projection.                          |
| `DOCS_CONTRACT_FAILED`           | Open the named entity and rule. Update its source or the applicable contract policy.                                                           |
| `DOCS_DERIVATION_SOURCE_MISSING` | Read the requested source context. Restore the source edition, select another existing source, or declare the target independent.              |
| `DOCS_DERIVATION_AMBIGUOUS`      | Select the source context precisely and resolve duplicate edition identities.                                                                  |
| `DOCS_DERIVATION_CYCLE`          | Read the reported dependency path and remove or redirect an edge.                                                                              |
| `DOCS_PLAN_STALE`                | The reviewed inputs or candidate changed. Generate a new preview, review the differences and apply that revision.                              |
| `DOCS_CONTENT_JSON`              | Check the reported block, property and line. Native documents require valid JSON and unique block IDs.                                         |
| `DOCS_TYPESCRIPT_REFERENCE`      | Verify that the requested public export exists in the resolved TypeScript entry. Check consumer module-resolution settings.                    |
| `DOCS_GRAPHQL_SCHEMA`            | Validate the captured GraphQL SDL and include its named type definitions.                                                                      |
| `DOCS_ASYNCAPI_SCHEMA`           | Check the AsyncAPI 3 file and resolve operation channel references within it.                                                                  |
| `DOCS_SOURCE_CONFLICT`           | Check record identities, edition dimensions, join cardinality and the enrichment field.                                                        |
| `DOCS_EDIT_INVALID`              | Check the patch range, expected source and supported block operation against the working copy.                                                 |
| `DOCS_STORE_INTEGRITY`           | Verify that the store returned the requested document and revision from the pinned release.                                                    |
| `DOCS_SKILL_REFERENCE`           | Match the full document identity and optional section ID in the published Skill target.                                                        |

If validation succeeds but deployment fails, run `docs verify` on the built revision. Check that the upload contains the active publication's files and that the host mounts the configured URL prefix. For missing documentation in an installed dependency, run the query from the consuming project and compare the exact installed software and documentation versions.

---
dimensions: { locale: en }
description: "Locate invalid input, stale plans and missing projected content using compiler diagnostics."
---

# Diagnose a failed build

Start with the first located error from the failing command. Find its code below, then use the message to identify the file, entity, field or operation. Use `docs diagnostics --json` for structured findings. Include the code, source path, line and document identity in reports. Keep an independently verified baseline when comparing or reviewing publications.

Run `docs error DOCS_VALUE_CYCLE` for the recovery text bundled with your CLI release. You can also quote a diagnostic containing several codes. Lookup runs locally without loading project code. Paste only the codes to keep sensitive text out of your shell history. Add `--json` for the release, matches and unrecognized codes.

[See a circular reference example](/reference/errors/access-context/#docs-value-cycle) or [publish an error reference for your own product](#publish-error-reference).

## Project, discovery and configuration [#project-configuration]

[Open individual fixes and shareable links](/reference/errors/project-configuration/).

| Code                       | Cause and recovery                                                                                                                                                                            |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_DEV_CONFIG`          | DevTools could not update the local configuration. Check the reported value in `docs.config.ts`, or use the source editor for settings assembled dynamically.                                 |
| `DOCS_DISCOVERY_METADATA`  | A discovery rule or metadata module does not describe valid captured resources. Check the descriptor array, source files and owned module path.                                               |
| `DOCS_DISCOVERY_PATTERN`   | A resource discovery pattern has invalid or repeated captures. Use a project-relative pattern with uniquely named captures.                                                                   |
| `DOCS_DISCOVERY_ROOT`      | The discovery root is hidden or outside the project. Choose a visible project-relative directory.                                                                                             |
| `DOCS_MARKDOWN_PARSER`     | The experimental build parser is unavailable or the option is invalid. Unset `DOCS_SDK_MARKDOWN_PARSER` to restore the default, or install the exact Sätteri version named by the diagnostic. |
| `DOCS_NEW_PATH`            | The new page path is outside content discovery or conflicts with an existing resource. Use an eligible content-relative path and preview again.                                               |
| `DOCS_NEW_TITLE`           | The scaffold title is empty, multiline or unsuitable for a heading. Supply one heading line.                                                                                                  |
| `DOCS_PROJECT_CODE_DENIED` | The operation would load or run trusted project code in a profile that forbids it. Keep the read-only mode or explicitly enable execution after reviewing the project.                        |
| `DOCS_PROJECT_INVALID`     | The project configuration, dimensions or component declarations are inconsistent. Inspect the reported entry against the applicable configuration schema.                                     |
| `DOCS_RESOURCE_CONFLICT`   | Keep one Value or associated resource at the same scope and name. Move another definition to a different scope or remove the duplicate.                                                       |
| `DOCS_RESOURCE_INVALID`    | The resource declaration, view or derivation is missing a required ID, selector or source. Correct the declaration before selecting the variant.                                              |
| `DOCS_RESOURCE_UNKNOWN`    | The resource provider or requested ID cannot be found. Register the owning provider and query a known resource identifier.                                                                    |
| `DOCS_RUN_DIRECTORY`       | An execution workspace is not an eligible local private directory. Use an owned project-local run directory that will not be served publicly.                                                 |
| `DOCS_SIDEBAR_AUTHORED`    | DevTools cannot reorder this sidebar without changing its navigation rules. Edit the owning navigation file or the sidebar definition in `docs.config.ts`.                                    |
| `DOCS_SITE_INVALID`        | Site configuration, generated assets or host mount overlap or are invalid. Check the reported field and match Site URL, Vite base and retained routes.                                        |
| `DOCS_SNAPSHOT_INPUT`      | Project code attempted to read a file outside the captured inputs or named an invalid path. Add the eligible file to discovery or docs.inputs.json.                                           |
| `DOCS_SNAPSHOT_MISSING`    | The baseline build lacks its project snapshot or dependency records. Rebuild or restore the matching retained publication.                                                                    |
| `DOCS_WORKBENCH_SOURCE`    | The requested Workbench action has no locally owned source it can edit. Select a local Markdown, MDX or authored document JSON input.                                                         |

> `DOCS_SITE_INVALID` When deploying under `/manual/`, check the configured public path and Vite base together. Rebuild and open a nested route under that prefix.

## Access, Context and preferences [#access-context]

[Open individual fixes and shareable links](/reference/errors/access-context/).

| Code                               | Cause and recovery                                                                                                                                                                |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_ACCESS_DELIVERY`             | The output would expose restricted content or cannot load its access definition. Use a request-authorized server publication, or export only the allowed public projection.       |
| `DOCS_ACCESS_INVALID`              | The access rule, policy name or configured session/view is invalid. Check the reported location against the server's enabled access definition.                                   |
| `DOCS_ACCESS_UNSUPPORTED`          | A restriction applies to an unsupported nested block or target. Move it to the section, fragment or callback that owns the protected content.                                     |
| `DOCS_CONTEXT_BATCH_SIZE`          | A Context batch exceeds the accepted range of 1 to 64 requests. Split the batch and preserve association with the original queries.                                               |
| `DOCS_CONTEXT_CONTENT_INVALID`     | A ContextContent block has invalid selectors, too many published combinations or an incompatible access mode. Narrow the selections and use public input for the projection.      |
| `DOCS_CONTEXT_DIRECTORY`           | The requested consumer lies outside the selected project. Run from the importing workspace or supply a consumer directory within that project.                                    |
| `DOCS_CONTEXT_INVALID`             | A Context key, value or default violates its declaration. Check the reported key, allowed choices and default from the compiled contract.                                         |
| `DOCS_CONTEXT_PAGE`                | The requested page is neither a valid Site URL nor an absolute published route. Use a published route or the destination's actual URL.                                            |
| `DOCS_CONTEXT_READ_ONLY`           | A Context value is locked where this write is attempted. Change the owning scope or host configuration if the value should be writable.                                           |
| `DOCS_CONTEXT_REMOTE`              | The request asks for installed-package or integration lookup through a remote Site. Perform that lookup from the consuming local project.                                         |
| `DOCS_CONTEXT_SCOPE`               | A quoted scope, key or local variant boundary is malformed. Correct the declared fields at the reported source span.                                                              |
| `DOCS_CONTEXT_UNAUTHORIZED`        | A Context consumer lacks the required grant. Declare the key and grant read or write only to the component that needs it.                                                         |
| `DOCS_CONTEXT_UNAVAILABLE`         | The requested edition, dimension or option cannot be selected. Inspect available editions and use a supported value or an explicit fallback policy.                               |
| `DOCS_DIMENSION_CONFLICT`          | Dimension declarations collide or disagree for the same logical scope or locale role. Keep one effective definition and align inherited declarations.                             |
| `DOCS_DIMENSION_CONDITION_INVALID` | A condition references an undeclared Dimension, an unavailable declaration value, or an owner outside its scope. Check the referenced IDs, dependency direction, and rule syntax. |
| `DOCS_DIMENSION_VALUES_INVALID`    | A static or derived Dimension yields invalid values. Inspect the reported key in the declaration or navigation source and confirm it yields supported choices.                    |
| `DOCS_PAGE_AVAILABILITY_INVALID`   | The page's availability map names an undeclared or incompatible preference value. Use values from the published Dimension declaration.                                            |
| `DOCS_TABS_BUDGET`                 | A bound content callback produced too many projections. Reduce the number of choices or separate independent variant groups.                                                      |
| `DOCS_TABS_INVALID`                | Bound tab choices are missing, duplicated or absent from the declared Context key. Use distinct labeled values allowed by that key.                                               |
| `DOCS_VALUE_BINDING`               | An expression tries to bind a missing, incompatible or non-writable Context key. Bind a declared writable key and supply the consumer's required grant.                           |
| `DOCS_VALUE_BUDGET`                | A value computation exceeded its dependency depth or read limit. Reduce the number of dependent reads or simplify nested computations.                                            |
| `DOCS_VALUE_COMPUTE`               | A registered value computation failed. Inspect its underlying error and confirm its declared inputs and capability grants.                                                        |
| `DOCS_VALUE_CYCLE`                 | Value computations form a dependency cycle. Break the reported chain before evaluating the value again.                                                                           |
| `DOCS_VALUE_MISSING`               | A value, computation or selected fact is not available in the requested Context. Declare it or select a context where it resolves.                                                |
| `DOCS_VALUE_REFERENCE`             | A native value expression or reference is malformed. Check its typed reference, key and selection syntax at the reported location.                                                |
| `DOCS_VALUE_TYPE`                  | The value resolved to an incompatible type, such as an object in a text position. Select a scalar field or use a renderer that supports the actual value.                         |

> `DOCS_VALUE_CYCLE` If `title` reads `label` and `label` reads `title`, give one of them a literal value. Run `docs validate` to check the remaining references.

## Pages, content and templates [#authoring]

[Open individual fixes and shareable links](/reference/errors/authoring/).

| Code                             | Cause and recovery                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_ANCHOR_DUPLICATE`          | Two headings, blocks or renderer outputs claim one fragment ID. Give each target a unique ID and update links.                                                                   |
| `DOCS_BLOCK_SCHEMA`              | A structured block fails its registered schema. Correct the reported block type or field in the authored JSON or structured source.                                              |
| `DOCS_COMPONENT_INVALID`         | An authored component or packaged island has an invalid declaration or module path. Check its exported entry, project-relative path and host framework.                          |
| `DOCS_COMPONENT_PROJECTION`      | A component has no usable projection at this position. Supply portable content and place block or inline rendering where supported.                                              |
| `DOCS_COMPONENT_PROPS`           | An authored component receives missing or invalid props. Compare the reported field with the component's literal props declaration.                                              |
| `DOCS_CONTENT_ARGUMENT`          | A structured content argument is unknown, required but missing, or has an incompatible value. Match the referenced fragment's declared parameters.                               |
| `DOCS_CONTENT_BLOCK`             | A structured block is unknown or cannot be projected with the target's registered types. Register its type or provide its required fallback.                                     |
| `DOCS_CONTENT_BLOCK_SOURCE`      | The block's projection rules do not allow that source in this placement. Move the block to a permitted source or update its reviewed projection policy.                          |
| `DOCS_CONTENT_CYCLE`             | Content includes itself through a chain of references. Remove one edge in the reported chain or link to the shared material instead of embedding it.                             |
| `DOCS_CONTENT_INVALID`           | A content tree, entity or block is malformed. Check the reported ID or field against the applicable content schema.                                                              |
| `DOCS_CONTENT_JSON`              | A native document JSON file failed to parse or validate. Fix the reported field, block or line and keep block IDs unique.                                                        |
| `DOCS_CONTENT_MARK`              | A text mark is invalid, such as a projected link nested inside another link. Flatten the link or use an allowed inline mark.                                                     |
| `DOCS_CONTENT_PIN`               | A referenced fact no longer matches its expected revision. Review the resolved fact and its source before updating the pin.                                                      |
| `DOCS_CONTENT_PLACEMENT`         | A content placement cannot resolve its target or output link. Ensure the view can resolve the requested document and target.                                                     |
| `DOCS_CONTENT_REFERENCE`         | A content reference has an invalid ID, unsupported argument or unavailable resolver. Check the reference syntax and whether the host exposes that target.                        |
| `DOCS_CONTENT_SELECTOR`          | A field selector does not identify an available scalar or supported property. Inspect the fact's shape and correct its selector.                                                 |
| `DOCS_CONTENT_SLOT`              | A composition slot has an invalid or conflicting binding. Check the declared slot name and the host's placement or overlay inputs.                                               |
| `DOCS_DOCUMENT_DUPLICATE`        | Two documents use the same edition identity or route. Fix their scope, ID or declared dimensions, or remove the unintended duplicate.                                            |
| `DOCS_EDIT_BUSY`                 | A commit is already in progress for this edit session. Await it before changing the working copy or committing again.                                                            |
| `DOCS_EDIT_INVALID`              | The selected patch, block locator or expected source does not match the draft. Read the current block and regenerate the reviewed patch.                                         |
| `DOCS_FRAGMENT_HEADING`          | An included fragment would break the heading hierarchy or exceed six levels. Adjust the fragment headings or include it at a shallower level.                                    |
| `DOCS_OUTLINE_DEPTH`             | The outline depth range is outside levels 1 through 6 or is reversed. Supply a valid inclusive depth range.                                                                      |
| `DOCS_OUTLINE_INVALID`           | The outline policy contains an unsupported kind list, grouping or value. Match the declaration to a supported view shape.                                                        |
| `DOCS_OUTLINE_UNKNOWN`           | A page or folder names an outline view that is not registered. Declare the view resource or select an available view name.                                                       |
| `DOCS_OVERLAY_INVALID`           | An authored overlay is malformed or conflicts with a full replacement. Match its target edition and patch schema, and choose one authored override.                              |
| `DOCS_OVERLAY_ORPHAN`            | An overlay's generated target can no longer be found. Restore the owning collection entry, retarget the overlay or remove the orphan.                                            |
| `DOCS_OVERLAY_STALE`             | The pinned document revision or the original value of a named field changed. Review the affected content before updating its pin.                                                |
| `DOCS_PAGE_INVALID`              | Page input or frontmatter does not match project constraints. Fix the reported field in the owning authored resource.                                                            |
| `DOCS_PROJECTION_LOSS`           | A rendering target omitted or reduced some source content. Check the indicated feature and severity, then supply a more complete projection when readers would lose information. |
| `DOCS_PROJECTION_MISSING`        | An MDX component or example has no projection for a required output. Register a portable fallback or enable the required renderer for the build.                                 |
| `DOCS_REQUIRED_SECTION_EMPTY`    | A template's required section projected no content. Supply the needed section data or review the template's required flag.                                                       |
| `DOCS_SCAFFOLD_MDX`              | An imported or generated HTML fragment has no authored MDX projection. Provide a supported MDX projection with a portable fallback.                                              |
| `DOCS_SCAFFOLD_SOURCE`           | The source scaffold cannot preserve the exact generated edition or it already has an authored replacement. Select the generated edition and review the conflicting source.       |
| `DOCS_SECTION_DUPLICATE`         | A template or document defines the same section ID more than once. Keep one definition per ID and preserve intended public references.                                           |
| `DOCS_SECTION_UNKNOWN`           | The requested section ID does not exist in that document edition. Inspect the generated section list and update only a valid target.                                             |
| `DOCS_TEMPLATE_CURSOR`           | A template inspection cursor no longer matches the query or current revision. Restart the inspection.                                                                            |
| `DOCS_TEMPLATE_GENERATION`       | A template's section generation or validation failed. Inspect the named template, selected inputs and reported section before rebuilding.                                        |
| `DOCS_TEMPLATE_INVALID_CONFIG`   | The template configuration, inheritance chain or widget declaration is invalid. Resolve duplicate inheritance and check the expected definitions and values.                     |
| `DOCS_TEMPLATE_OPERATION_DENIED` | The template binding does not allow the requested edit. Use a supported operation or edit its owning source directly.                                                            |
| `DOCS_TEMPLATE_SOURCE_ONLY`      | This template has no editable JSON binding. Modify its owning source definition or add an intended binding first.                                                                |
| `DOCS_TEMPLATE_UNKNOWN`          | The requested template or its base was not discovered. Place the owning resource in discovery, register it explicitly or fix the requested ID.                                   |

> `DOCS_ANCHOR_DUPLICATE` If two headings end with `[#setup]`, give the second one a distinct ID such as `[#server-setup]`. Update links intended for that heading.

> `DOCS_DOCUMENT_DUPLICATE` Check whether an authored page and a generated record both claim `guide/install` in English. Give the generated record its own ID if it describes another task.

## Sources, providers and extensions [#source-providers]

[Open individual fixes and shareable links](/reference/errors/source-providers/).

| Code                          | Cause and recovery                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_ASSET_INVALID`          | A local or remote asset fails its path, origin, media, size or digest policy. Fix the identified resource input or its declared policy before recapturing.                               |
| `DOCS_CMS_SOURCE`             | A CMS snapshot has the wrong shape for the adapter. Inspect the reported field and capture the expected export, blocks or entries format.                                                |
| `DOCS_EXTENSION_CONFLICT`     | Compare the installed Core version with the extension’s `sdk` range. Check for conflicting IDs, types and operation effects. Remove duplicate activations or assign distinct identities. |
| `DOCS_EXTENSION_INVALID`      | An extension declaration or contribution is invalid. Inspect its versioned definition and the reported resource or component field.                                                      |
| `DOCS_EXTENSION_LOAD`         | An enabled extension entry cannot be imported. Install the intended package version and check the configured public export.                                                              |
| `DOCS_EXTENSION_SCHEMA`       | An extension's Standard Schema or its validation result is invalid. Check the schema implementation and the reported field and issues.                                                   |
| `DOCS_EXTENSION_SKILL`        | A Skill reference and the enabled extension or installed artifact do not match. Select one enabled extension and verify its declared Skill path and package.                             |
| `DOCS_EXTENSION_UNKNOWN`      | A referenced entity, hook or extension contribution is unavailable. Enable its owning extension or correct the declared identifier.                                                      |
| `DOCS_GIT_SOURCE`             | A Git source is missing, unpinned or cannot be restored. Verify the registered repository, ref, selected directory and lock before restoring it.                                         |
| `DOCS_HTTP_SOURCE`            | An HTTP source declaration, response or mount is invalid. Check its capture settings, granted origin, revision and destination before syncing again.                                     |
| `DOCS_NOTION_SOURCE`          | A Notion capture has a malformed ID, invalid response or unsupported payload. Check the source declaration and capture the expected page or database again.                              |
| `DOCS_REGISTRY_PIN`           | An installed registry resource differs from its reviewed binding. Review the installed entry and refresh the pinned binding before rebuilding.                                           |
| `DOCS_REGISTRY_RESOURCE`      | A requested registry entry is unknown, incompatible or invalid. Check the registry, resource ID and matching installed dependency.                                                       |
| `DOCS_SKILL_CONFLICT`         | Two Skills publish the same route, or two reference files in one Skill share a route. Give one `skillDocs()` source a `namespace`, exclude one Skill, or rename one reference file.      |
| `DOCS_SKILL_LICENSE`          | A Skill from a Git source declares no license and has no `LICENSE` or `COPYING` file. Confirm that the upstream terms allow redistribution, then set `license` on the source entry.      |
| `DOCS_SKILL_LINK`             | A relative link in a Skill leaves its directory or names a missing, hidden or oversized file, so the page shows its text. Link to a file inside the Skill or use an absolute URL.        |
| `DOCS_HOSTED_PAGE_URL`        | Supply a site-relative path or an absolute HTTPS URL without credentials.                                                                                                                |
| `DOCS_HOSTED_PAGE_PROJECTION` | Supply a captured Markdown file ending in `.md` for the hosted page’s portable projection.                                                                                               |
| `DOCS_SOURCE_INPUT`           | The Source read an undeclared input. Add the captured path to its declared inputs or change the read.                                                                                    |
| `DOCS_SOURCE_DECLARATION`     | Declare distinct supported output categories and check that emitted facts match any declared entity types.                                                                               |
| `DOCS_SOURCE_SELECTION`       | Acknowledge only the exact predicate supplied by the host and verify all returned records satisfy it.                                                                                    |
| `DOCS_SOURCE_ASSET`           | Use unique project-relative asset paths and supply bytes for each asset. Resolve conflicts between Sources and Views.                                                                    |
| `DOCS_SOURCE_CANCELLED`       | A source read, extraction or synchronization was cancelled. Restart from a live request and retain the last verified capture until a new one succeeds.                                   |
| `DOCS_SOURCE_CONFLICT`        | A Source record, view or enrichment join conflicts by field, identity or cardinality. Check the adapter inputs and matching dimensions.                                                  |
| `DOCS_SOURCE_CYCLE`           | Inspect the reported Source dependency chain and remove a dependency or extract a shared input.                                                                                          |
| `DOCS_SOURCE_INVALID`         | A captured source or adapter result is malformed. Fix the data format, declaration or record at the reported location, then capture again if needed.                                     |
| `DOCS_ROUTE_PARAMETERS`       | Check the named parameter’s _meta declaration, ancestor keys and Source records. Use unique path-safe keys and slugs, and keep each list finite.                                         |
| `DOCS_SOURCE_MISSING`         | Check the capture and discovery rules or enable the owning Source.                                                                                                                       |
| `DOCS_SOURCE_PERMISSION`      | An adapter requested an input outside its explicit grant. Narrow the read or grant only the necessary path, origin or database in the producer.                                          |
| `DOCS_SOURCE_REFERENCE`       | A declared source reference is malformed or names a disallowed path or export. Use a valid captured path and supported public export.                                                    |
| `DOCS_SOURCE_SECRET`          | A Source requested a secret with an invalid name or from a host without secret access. Declare it on an authorized producer and use the expected environment name.                       |
| `DOCS_SOURCE_SECRET_MISSING`  | A required declared producer environment variable is unavailable. Provide it in the authorized process environment and keep it out of the published files.                               |
| `DOCS_STORYBOOK_ENTRY`        | The requested Storybook entry is missing or has invalid metadata. Inspect its ID and type in the captured index.                                                                         |
| `DOCS_STORYBOOK_INDEX`        | The captured Storybook index is not a supported v4 or v5 index. Export the built index with its entries and capture it again.                                                            |
| `DOCS_STORYBOOK_URL`          | The configured Storybook base is invalid. Use the absolute HTTP(S) directory of the deployed Storybook build.                                                                            |
| `DOCS_TOKEN_SOURCE`           | A captured design-token source does not meet the adapter's shape or reference constraints. Fix the named token path and its value or alias.                                              |

> `DOCS_SOURCE_INVALID` For an invalid JSON record, open the source path in the diagnostic. Check the reported field against the adapter schema before regenerating the page.

## Schema and TypeScript extraction [#schema-types]

[Open individual fixes and shareable links](/reference/errors/schema-types/).

| Code                        | Cause and recovery                                                                                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_API_SOURCE`           | A schema reference definition lacks a valid document ID. Use a stable ID for the schema resource and check the reported field.                                             |
| `DOCS_ASYNCAPI_SCHEMA`      | The captured AsyncAPI 3 document or a structural channel reference is invalid. Validate the YAML/JSON and resolve operation channel references inside the file.            |
| `DOCS_GRAPHQL_SCHEMA`       | The captured GraphQL SDL is malformed or incomplete. Validate the local schema and include all referenced named type definitions.                                          |
| `DOCS_OPENAPI_INVALID`      | A captured OpenAPI document or field is invalid for its OpenAPI version. Validate the spec and inspect the exact operation or schema path in the diagnostic.               |
| `DOCS_OPENAPI_REF`          | A reference points outside the capture, uses an invalid fragment or names an absent component. Fix the relative path and JSON Pointer in the declaring file.               |
| `DOCS_TWOSLASH`             | A code sample cannot be checked or its TypeScript annotations are invalid. Read the emitted TypeScript issue and align imports, compiler settings or expected diagnostics. |
| `DOCS_TYPESCRIPT_CONFIG`    | The extraction or example compiler could not read a valid TypeScript configuration. Correct the located tsconfig option or reference.                                      |
| `DOCS_TYPESCRIPT_ENTRY`     | A requested source or package entry cannot resolve TypeScript declarations. Install the intended package and select an entry that exposes types.                           |
| `DOCS_TYPESCRIPT_REFERENCE` | A generated reference names an export the resolved entry cannot provide. Verify the exact installed subpath and selected symbol under the consumer's module resolution.    |

> `DOCS_OPENAPI_REF` For a missing `#/components/schemas/Order`, check the spelling and case of the key in `components.schemas` in the referenced file.

## Derivations, examples and build profiles [#derivations-examples]

[Open individual fixes and shareable links](/reference/errors/derivations-examples/).

| Code                                   | Cause and recovery                                                                                                                                                                        |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_BUILD_PROFILE_AMBIGUOUS`         | Several build profiles match the same resource variant. Narrow their context matches or choose explicit precedence.                                                                       |
| `DOCS_BUILD_PROFILE_INPUT`             | A build profile requests a file outside its captured input set. Declare a captured project-relative source or environment input.                                                          |
| `DOCS_BUILD_PROFILE_OUTPUT`            | The profile returned invalid, duplicate or missing assets or entry paths. Validate its asset names and ensure all entry and dependency paths exist in its output.                         |
| `DOCS_DERIVATION_AMBIGUOUS`            | Several source editions match the requested derivation. Select exact source dimensions or remove duplicate matching sources.                                                              |
| `DOCS_DERIVATION_CANCELLED`            | A derivation was cancelled before producing a valid candidate. Resume with an active request and the current inputs.                                                                      |
| `DOCS_DERIVATION_CONFLICT`             | Derivation records or steps conflict at a source, target or generated output. Inspect the diagnostic and resolve the conflicting definitions before retrying.                             |
| `DOCS_DERIVATION_CURSOR`               | The derivation pagination cursor no longer matches the report. Restart with the desired filters and use the returned cursor.                                                              |
| `DOCS_DERIVATION_CYCLE`                | Source and target dependencies form a cycle. Follow the reported path and remove or redirect one dependency.                                                                              |
| `DOCS_DERIVATION_FAILED`               | A derivation step or its validation failed. Inspect the located step, selected inputs and underlying error, then rerun the plan.                                                          |
| `DOCS_DERIVATION_INVALID`              | A derivation selector, source reference or step declaration is invalid. Supply a supported document or fact reference and valid Context or step options.                                  |
| `DOCS_DERIVATION_LOCK`                 | The acknowledgement file does not match the supported lock schema. Recover the last valid file or regenerate records through a reviewed confirmation.                                     |
| `DOCS_DERIVATION_MIGRATION`            | The legacy publication or receipt cannot supply historical source acknowledgements. Supply the full verified legacy semantic publication and validate the candidate before installing it. |
| `DOCS_DERIVATION_REVIEW`               | The confirmation token is malformed or does not match the reviewed scope. Generate a new plan using the intended document and Context filters.                                            |
| `DOCS_DERIVATION_SOURCE_MISSING`       | The requested derivation source does not exist in the selected context. Restore the source edition, select an existing one, or declare the target independent.                            |
| `DOCS_DERIVATION_STALE`                | Inputs, source revisions or the generation contract changed after review. Inspect the new inputs and generate and approve a fresh plan.                                                   |
| `DOCS_EXAMPLE_AMBIGUOUS`               | Several example variants or fallbacks match the same request. Narrow the selectors or choose one declared fallback.                                                                       |
| `DOCS_EXAMPLE_DISCOVERY`               | A discovered example has invalid metadata or a source outside the permitted project files. Correct the descriptor or its project-relative source.                                         |
| `DOCS_EXAMPLE_EVIDENCE`                | An example verification or snapshot artifact is malformed or missing. Read the reported artifact and rerun the declared checks with the expected outputs.                                 |
| `DOCS_EXAMPLE_INPUT_CHANGED`           | An input changed while checks were running. Rebuild and verify from one stable snapshot.                                                                                                  |
| `DOCS_EXAMPLE_INVALID`                 | An example reference, registration or mount option is invalid. Check its ID, selected Context and example declaration.                                                                    |
| `DOCS_EXAMPLE_PERMISSION`              | Example verification would execute project code without permission. Review the project and pass --allow-execute only for trusted examples.                                                |
| `DOCS_EXAMPLE_PUBLICATION_STALE`       | Rendered example checks need a current publication. Rebuild the project from the same source and rerun the verification.                                                                  |
| `DOCS_EXAMPLE_UNVERIFIED`              | The requested example has no applicable verification checks. Declare checks for that example and variant before requesting a verified outcome.                                            |
| `DOCS_EXAMPLE_VERIFICATION_MISSING`    | No receipt exists for one of the declared checks. Run the example verification and publish its resulting evidence.                                                                        |
| `DOCS_EXAMPLE_VERIFICATION_STALE`      | The example, environment or selected inputs changed since verification. Rerun the checks against the build intended for publication.                                                      |
| `DOCS_EXAMPLE_VERIFICATION_UNDECLARED` | An existing receipt has no matching current declaration. Restore its intended declaration and rerun checks, or drop the obsolete evidence.                                                |
| `DOCS_EXAMPLE_VERIFICATION_UNVERIFIED` | The receipt cannot establish a passing result for the example. Inspect the named variant and check outcomes, then fix and rerun the failing check.                                        |

> `DOCS_DERIVATION_STALE` Run `docs derivations --status stale --json`. Review the new source beside its translation before generating a new confirmation plan.

## Semantic data, navigation and contracts [#semantic-diagnostics]

[Open individual fixes and shareable links](/reference/errors/semantic-diagnostics/).

| Code                         | Cause and recovery                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_CHECK_CURSOR`          | A contract findings cursor is invalid for this check or snapshot. Restart the same check to get a new cursor.                                                       |
| `DOCS_CONTRACT_CONFIG`       | A contract rule, exception or claim assertion is malformed. Check its entity ID, selector, severity and declared values.                                            |
| `DOCS_CONTRACT_FAILED`       | A declared contract failed for a published fact or document. Follow the finding's evidence to repair the owning input, or review a justified exception.             |
| `DOCS_ENTITY_CONFLICT`       | Providers or documents emit incompatible data for one entity variant. Give each contributed fact a distinct identity or reconcile its sources.                      |
| `DOCS_ENTITY_CURSOR`         | The entity cursor is invalid or belongs to another query or revision. Restart the query with the intended type and context.                                         |
| `DOCS_ENTITY_INVALID_ID`     | An entity ID lacks its required type prefix or stable path. Correct the originating fact definition and its references.                                             |
| `DOCS_ENTITY_SCHEMA`         | An entity does not satisfy its registered schema. Correct the provider payload at its reported field or update the schema intentionally.                            |
| `DOCS_HEADING_INDEX_MISSING` | The pinned publication does not have the required heading index. Rebuild with a compiler that records headings or read the whole available section.                 |
| `DOCS_IMPACT_CURSOR`         | The impact cursor does not match the baseline, filters or snapshot. Restart the impact report with the desired arguments.                                           |
| `DOCS_NAVIGATION_INVALID`    | A view definition, query link or group is invalid. Check the named navigation resource's shape and destinations.                                                    |
| `DOCS_NAVIGATION_PLACEMENT`  | The requested placement ID does not belong to that document. Select a placement from this publication and view.                                                     |
| `DOCS_NAVIGATION_TRANSFORM`  | A navigation transform failed for the selected view. Inspect its reported source and verify it returns supported nodes and routes.                                  |
| `DOCS_QUERY_CYCLE`           | A document query depends on its own output through one or more views. Narrow the queried scopes so the views have a clear dependency order.                         |
| `DOCS_DATA_INVALID`          | A variant data file is malformed or does not match the schema. Correct the indicated file and use only fields accepted by the producer.                             |
| `DOCS_DATA_CONFLICT`         | More than one data file matches the requested dimensions at the same specificity. Keep one declaration or add a variant for the combined dimensions.                |
| `DOCS_QUERY_AMBIGUOUS`       | The query matches multiple editions of the same document or entity. Supply precise Context or resolve competing candidates.                                         |
| `DOCS_QUERY_RANGE`           | A collection offset or limit is invalid. Supply non-negative safe integers for pagination.                                                                          |
| `DOCS_QUERY_SOURCE`          | A collection or view cannot be located from the current query. Supply its declared ID and enable or discover the owning source.                                     |
| `DOCS_RELATION_CONFLICT`     | The semantic graph contains incompatible relations for the same endpoints or ordering. Inspect the contributing producers and reconcile the duplicate relationship. |
| `DOCS_RELATION_CONTEXT`      | The relationship's variants do not satisfy its context constraints. Align the related entity dimensions or revise the declared relationship policy.                 |
| `DOCS_RELATION_CURSOR`       | The relation cursor is stale or outside this result set. Restart the query for the selected direction, type and Context.                                            |
| `DOCS_RELATION_UNKNOWN`      | A relation uses an unregistered type or a target that cannot be resolved. Declare the type or correct the related entity IDs.                                       |
| `DOCS_SEMANTIC_MISSING`      | The selected publication lacks its semantic index or compatible sharded output. Rebuild with the semantic target and deploy the complete revision.                  |
| `DOCS_SEMANTIC_REVISION`     | The semantic index revision differs from the expected value. Verify the index and manifest were delivered from the same build.                                      |
| `DOCS_SHARD_INVALID`         | A pinned semantic pointer or shard contains invalid data, revision or provenance. Restore the complete matching artifact set and verify its inventory.              |
| `DOCS_TRACE_LIMIT`           | An evidence traversal limit is invalid or prevents continued tracing. Supply a positive safe traversal bound appropriate for the query.                             |
| `DOCS_VIEW_INVALID`          | A native view or composed source view is invalid or has no owning document. Check its matching authored page, unique source association and view declaration.       |

> `DOCS_ENTITY_CONFLICT` If two providers publish different types for the same button prop in one edition, keep one authoritative declaration or publish the types in separate versions.

## Publication, dependencies and Reader [#publication-reader]

[Open individual fixes and shareable links](/reference/errors/publication-reader/).

| Code                              | Cause and recovery                                                                                                                                                                         |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DOCS_ARTIFACT_INTEGRITY`         | An inventory entry is absent, malformed, or differs from the actual bytes or build. Restore the complete matching revision and verify it against a separately retained digest.             |
| `DOCS_ARTIFACT_INVENTORY_MISSING` | The output has no artifacts.json. Rebuild with a version that writes an inventory or restore the inventory shipped with the exact release.                                                 |
| `DOCS_BUILD_FAILED`               | The Site or Next.js development build stopped with an unclassified failure. Inspect the original error and fix the failing input or host step, then rebuild.                               |
| `DOCS_BUILD_MISSING`              | The chosen publication directory or baseline has no manifest. Build the intended project or pass the directory of the retained publication.                                                |
| `DOCS_BUILD_REVISION`             | The build differs from the expected revision. Select the requested build or explicitly authorize the new revision after checking it.                                                       |
| `DOCS_DEPLOYMENT_INVALID`         | The deployment target, output layout or revision does not satisfy its adapter. Rebuild and stage the matching release with the target's documented options.                                |
| `DOCS_DIFF_CURSOR`                | The diff cursor does not match the current pair of publications or filters. Restart the comparison.                                                                                        |
| `DOCS_FEDERATION_INVALID`         | A federated publication mapping is invalid or conflicts with local routes. Check its mounted path, source manifest and configured revision.                                                |
| `DOCS_LINKER_MISSING`             | The CLI cannot load the separate Linker package needed for the request. Install a compatible @docs-sdk-dev/linker in the consuming project.                                                |
| `DOCS_PACKAGE_INCLUDE`            | A package include declaration or requested export is invalid for the installed documentation package. Check the declared public names, grant and installed revision.                       |
| `DOCS_PUBLICATION_INVALID`        | The selected build, publication target or delivery adapter is inconsistent. Match the server and public files by revision and check the declared delivery target and output paths.         |
| `DOCS_PUBLICATION_MISSING`        | No local publication record matches the requested revision. Restore that publication or build and select an available revision.                                                            |
| `DOCS_PUBLIC_CONFLICT`            | A declared artifact collides with another owner or a Site-reserved path. Rename the input or change the destination so every published path has one owner.                                 |
| `DOCS_READ_CURSOR`                | The Markdown or block read cursor is invalid or tied to another revision. Restart reading the exact current resource before paginating.                                                    |
| `DOCS_REFERENCE_CONFLICT`         | Several publications compete for one imported software package. Select one compatible pinned publication per package in this host.                                                         |
| `DOCS_REFERENCE_DENIED`           | The host has not granted a pinned publication for the referenced external project. Supply an explicitly authorized version or remove the reference.                                        |
| `DOCS_REFERENCE_INVALID`          | A document identity, external project pin or referenced value is malformed. Use the supported typed identity and digest for the resolved publication.                                      |
| `DOCS_REFERENCE_UNKNOWN`          | The referenced document, section or entity cannot be resolved. Inspect its exact identity, dimensions and owning package export.                                                           |
| `DOCS_RELEASE_MISSING`            | The content store does not have the requested historical release. Use an existing release ID or restore it from retained storage.                                                          |
| `DOCS_REMOTE_CHANGED`             | The remote publication changed between reads. Pin one verified inventory and retry from a stable server revision.                                                                          |
| `DOCS_REMOTE_FETCH`               | The remote host returned an error or bytes that violate fetch limits. Check the HTTP response, mount path and server delivery of the required artifact.                                    |
| `DOCS_REMOTE_PIN`                 | The supplied remote pin is not a valid SHA-256 inventory digest. Pass the 64 lowercase hex digits from the release's trusted receipt.                                                      |
| `DOCS_REMOTE_PIN_MISMATCH`        | The remote inventory bytes differ from the independently supplied pin. Fetch the correct release and review a new pin only after authenticating it.                                        |
| `DOCS_REMOTE_PUBLICATION_MISSING` | The remote URL does not expose an artifact inventory. Use the published base URL including its mount path, or restore the deployment's artifacts.json.                                     |
| `DOCS_REMOTE_URL`                 | The Site URL is invalid for remote reading. Use an HTTP or HTTPS base URL without embedded credentials, query or fragment.                                                                 |
| `DOCS_REVISION_CONFLICT`          | The stored document changed before the conditional write. Reload the current revision and review the changes before retrying the commit.                                                   |
| `DOCS_SKILL_INVALID`              | A published Skill or a `SKILL.md` has invalid instructions, names or files. Supply the required fields, keep each name equal to its directory and use unique reference names.              |
| `DOCS_SKILL_PACKAGE`              | The Skill publication has no owning package name or version. Supply both in the producer's package manifest.                                                                               |
| `DOCS_SKILL_REFERENCE`            | A Skill reference selects an absent document edition or section. Use the full published identity and a section ID that exists there.                                                       |
| `DOCS_STORE_INTEGRITY`            | A store returned malformed content or the wrong document revision for a pinned read, batch or release. Check the requested identity and revision against durable state before exposing it. |

> `DOCS_REFERENCE_UNKNOWN` If a guide links to `/guide/install/`, run `docs explain /guide/install/` in the project. Check the target route and edition before changing the authored link.

## Web hosts and rendering [#rendering]

[Open individual fixes and shareable links](/reference/errors/rendering/).

| Code                       | Cause and recovery                                                                                                                                        |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_NATIVE_PAGE_CLIENT`  | An interactive native page imports Node-only code or a source outside its client graph. Move the import behind a server boundary or make the view static. |
| `DOCS_NATIVE_PAGE_CONTENT` | A native page projected content that is not a semantic block, block array or content group. Return one of those shapes from the projection.               |
| `DOCS_NATIVE_PAGE_INVALID` | The native page is missing a supported project-relative TypeScript module or has invalid config. Check its declared module and owning renderer.           |
| `DOCS_NATIVE_VIEW_CONTENT` | The native renderer omits or repeats the published semantic body or changes its heading order. Render that body once and preserve its visible anchors.    |
| `DOCS_NATIVE_VIEW_STALE`   | The rendered source differs from the prepared Web publication. Regenerate the publication from the current native source before rendering.                |
| `DOCS_NEXT_ROUTE`          | The configured native App Router route cannot be safely generated or mapped. Check the reserved route directory, parameters and owning host module.       |
| `DOCS_RENDERER_ANCHOR`     | A renderer removed, duplicated or changed a canonical anchor. Render the supplied anchor unchanged or call renderDefault().                               |
| `DOCS_RENDERER_ISLAND`     | A renderer changed a registered island or its child activation slot. Preserve its ownership boundary through renderDefault().                             |
| `DOCS_WEB_ADAPTER_MISSING` | The producer needs a compatible Site renderer for Web output. Install the appropriate Site package or select a portable target.                           |

> `DOCS_RENDERER_ANCHOR` If a heading override drops `id="setup"`, preserve the supplied ID and open the rebuilt page at `#setup`.

## Metadata, site audit and search [#metadata-audit]

[Open individual fixes and shareable links](/reference/errors/metadata-audit/).

| Code                               | Cause and recovery                                                                                                                                                        |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_EVAL_INVALID`                | The retrieval dataset or run evidence is malformed. Follow the reported item or assertion and supply the expected text, citation or selector.                             |
| `DOCS_EVAL_REVISION`               | The dataset or search index differs from the expected revision. Compare or rerun against the same frozen dataset and publication.                                         |
| `DOCS_LINK_BROKEN`                 | A link points to a route, redirect, asset or heading missing from the selected publication. Correct the destination or publish the target before rebuilding.              |
| `DOCS_METADATA_CANONICAL`          | A canonical override has no valid site base or does not point to a public route. Set site.url and select a public canonical destination.                                  |
| `DOCS_METADATA_CONFLICT`           | Two metadata inputs supply the same conventional resource or field. Keep one owner or make the intended override explicit.                                                |
| `DOCS_METADATA_IMAGE`              | A social image file is missing or outside the public resource boundary. Reference an available public image or capture the intended local asset.                          |
| `DOCS_METADATA_INVALID`            | Metadata is malformed or violates its declared schema. Check the reported field and use serializable custom data and distinct display names.                              |
| `DOCS_METADATA_ROBOTS`             | A robots rule or site path is invalid. Use the expected site-relative path form and review the deployed robots output.                                                    |
| `DOCS_OG_ASSET_LIMIT`              | An Open Graph generation exceeds the local asset count or byte limit. Reduce the number or size of fonts and drawings supplied to the renderer.                           |
| `DOCS_OG_ASSET_MISSING`            | A configured Open Graph font or logo is missing from this publication. Resolve it relative to its declaration and include it in the captured project.                     |
| `DOCS_OG_CACHE_READ`               | The image build could not read its cache entry. Inspect the path and read permissions and recreate the cache from the same inputs if needed.                              |
| `DOCS_OG_CACHE_WRITE`              | The image build could not persist its cache entry. Ensure the cache path is writable and available, then retry.                                                           |
| `DOCS_OG_DIMENSIONS`               | The image width, height or pixel area is outside the supported range. Select dimensions within the bounds in the diagnostic.                                              |
| `DOCS_OG_ENGINE_MISSING`           | The default image renderer cannot load its optional engine. Install the documented compatible renderer in the producer or configure a supported renderer.                 |
| `DOCS_OG_FONT_MISSING`             | The configured image renderer has no suitable font for the selected language or text. Provide a matching font package or a captured local font.                           |
| `DOCS_OG_GENERATION`               | The selected Open Graph image generator failed. Inspect its underlying exception, fonts and template settings and rebuild before relying on the image.                    |
| `DOCS_OG_INVALID_PNG`              | The renderer returned invalid PNG bytes, the wrong dimensions or an oversized image. Make its result a valid PNG within the declared size and byte bounds.                |
| `DOCS_OG_RENDERER`                 | The metadata names a renderer the project has not registered. Register it or select a known renderer.                                                                     |
| `DOCS_OG_TEMPLATE`                 | The metadata selects an unknown Open Graph template. Register the template or change the selection to an available template.                                              |
| `DOCS_OG_UNKNOWN_GENERATOR`        | The configured image generator cannot be selected. Correct its identifier and verify the corresponding contribution is enabled.                                           |
| `DOCS_REDIRECT_INVALID`            | A redirect source or destination is invalid, duplicated or hides a current page. Use valid source paths, unique entries and a destination in the build or an allowed URL. |
| `DOCS_SEARCH_CURSOR`               | The cursor is invalid or does not match the query and publication. Restart the search with the intended parameters.                                                       |
| `DOCS_SEARCH_INVALID`              | The search adapter definition or returned page is malformed. Check the named adapter, query contract and result identifiers.                                              |
| `DOCS_SEARCH_MISSING`              | The selected publication has no search index. Build with the search target and deploy the resulting index alongside the matching manifest.                                |
| `DOCS_SEARCH_UNAVAILABLE`          | The search backend could not answer. Check service health, endpoint access and the indexed revision, or use an authorized native fallback.                                |
| `DOCS_SITE_ANCHOR`                 | Rendered HTML is missing a published heading anchor. Restore the exact anchor on the visible heading or semantic target.                                                  |
| `DOCS_SITE_CANONICAL`              | A page has no valid canonical URL. Set site.url or supply its correct absolute canonical address.                                                                         |
| `DOCS_SITE_CANONICAL_DUPLICATE`    | Several pages publish the same canonical URL. Review canonical overrides and use a unique canonical destination per independently indexed page.                           |
| `DOCS_SITE_DESCRIPTION`            | The rendered page is missing a useful description. Add one through its metadata so search and previews can describe the page.                                             |
| `DOCS_SITE_FEED`                   | A published RSS feed does not have a readable channel or title. Fix the feed generator and verify the published XML.                                                      |
| `DOCS_SITE_HEADING`                | A rendered page has no suitable primary heading. Render the published article title as the main heading.                                                                  |
| `DOCS_SITE_HREFLANG`               | An edition is missing a reciprocal language alternate. Link the affected published editions to each other with the correct language tags.                                 |
| `DOCS_SITE_IMAGE_ALT`              | A rendered image lacks alternative text. Describe its relevant content or provide empty alt for a decorative image.                                                       |
| `DOCS_SITE_INDEXING`               | The robots directive, sitemap or canonical policy disagrees about whether a page is indexable. Align output and remove noindex pages from the sitemap.                    |
| `DOCS_SITE_LINK`                   | A link in rendered HTML points to a missing file, page or fragment. Repair the link or target. Mark links to host-owned routes with `rel="external"`.                     |
| `DOCS_SITE_METADATA_DUPLICATE`     | The rendered page repeats metadata such as title or link preview fields. Give each required head value one owner in the host layout.                                      |
| `DOCS_SITE_OG_URL`                 | The Open Graph URL differs from the page's canonical URL. Set both to the same published destination.                                                                     |
| `DOCS_SITE_REDIRECT`               | The emitted redirect and its readable link do not point to the declared destination. Rebuild the redirect and verify both in the staged files.                            |
| `DOCS_SITE_ROBOTS`                 | The robots.txt output has an invalid Sitemap URL or directive. Use the absolute deployed sitemap address and check the emitted file.                                      |
| `DOCS_SITE_SITEMAP`                | The deployment lacks a readable sitemap for canonical documents. Generate and upload the manifest-matched sitemap.                                                        |
| `DOCS_SITE_SITEMAP_UNEXPECTED_URL` | The sitemap lists a URL outside the public canonical index. Remove obsolete, alternate or restricted URLs that should not be listed.                                      |
| `DOCS_SITE_SITEMAP_URL`            | An indexable canonical page is missing from the sitemap. Check its indexing policy and regenerate the sitemap with that page.                                             |
| `DOCS_SITE_SOCIAL_ALT`             | The Open Graph image has no alternative text. Add a description to its metadata.                                                                                          |
| `DOCS_SITE_SOCIAL_FORMAT`          | Social image type or dimensions do not match the delivered file. Correct the metadata or produce the declared image.                                                      |
| `DOCS_SITE_SOCIAL_IMAGE`           | The declared image is absent from the publication or lacks a public URL. Publish the image together with the revision and check the absolute address.                     |
| `DOCS_SITE_TITLE`                  | The rendered page has no readable document title. Set the page title or fix title rendering in the host head.                                                             |
| `DOCS_SITE_VIEWPORT`               | The rendered HTML lacks a device-width viewport. Set the viewport through the host's document head or metadata API.                                                       |

> `DOCS_LINK_BROKEN` For `/guide/install/#node`, check both the page and its `node` heading. Run `docs build` and then `docs audit --site` after fixing the link.

## Operation, migration and write review [#operations]

[Open individual fixes and shareable links](/reference/errors/operations/).

| Code                              | Cause and recovery                                                                                                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCS_COMMAND_FAILED`             | A subprocess or CLI command failed. Read its earlier output and exit status, then fix its arguments, inputs or executable before retrying.                                                |
| `DOCS_MIGRATION_CONFLICT`         | Multiple source pages or declarations claim the same destination. Resolve the conflicting inputs in the preview before applying it.                                                       |
| `DOCS_MIGRATION_CURSOR`           | The migration file cursor is invalid or stale. Restart reading the candidate file from the current plan.                                                                                  |
| `DOCS_MIGRATION_FILE`             | The requested file is absent from the migration candidate. Read the plan's listed paths and choose a file it actually proposes.                                                           |
| `DOCS_MIGRATION_SOURCE`           | The importer cannot read or interpret the source configuration or content layout. Verify the source root, TOC and format-specific options in preview.                                     |
| `DOCS_OPERATION_AUDIT_FAILED`     | Audit log write failed; the operation status is unchanged. Check the result and log permissions. Do not retry a successful write.                                                         |
| `DOCS_OPERATION_DENIED`           | The selected operation needs effects the host has not granted. Choose an eligible read-only operation or run under the explicitly authorized profile.                                     |
| `DOCS_OPERATION_FAILED`           | The handler failed without a more specific operation diagnostic. Preserve the original error and check the inputs and failing host dependency before retrying.                            |
| `DOCS_OPERATION_INPUT`            | The supplied request does not satisfy the operation's argument schema or preconditions. Correct the reported path and use the versioned operation descriptor.                             |
| `DOCS_OPERATION_OUTPUT`           | A handler returned a result that does not satisfy its public output schema. Compare the produced fields with the declared result before consuming them.                                   |
| `DOCS_OPERATION_UNKNOWN`          | The descriptor or operation name is absent from this registry. Query its current catalog and use a version available in that host.                                                        |
| `DOCS_OPERATION_VERSION`          | The requested operation version differs from the installed descriptor. Read the host's operation catalog and use the accepted version and schema.                                         |
| `DOCS_PLAN_CONTENT`               | The plan has no changed Markdown for the requested document and side. Choose an affected document and a side listed by the plan.                                                          |
| `DOCS_PLAN_CURSOR`                | Pagination for saved plan content is invalid or stale. Restart reading the plan from its current revision.                                                                                |
| `DOCS_PLAN_INCOMPLETE`            | The plan lacks required validation inputs or a saved preview, revision or artifact diff. Restore missing inputs such as the lockfile and generate a new plan with the requested evidence. |
| `DOCS_PLAN_STALE`                 | Source inputs or reviewed candidate bytes changed. Generate and inspect a fresh plan, then apply that revision.                                                                           |
| `DOCS_PLAN_UNKNOWN`               | The plan ID is invalid, missing or no longer saved. Generate a fresh plan in the same project.                                                                                            |
| `DOCS_REFACTOR_ACCESS`            | The proposed edit would change document or inherited access. Review the source and destination access policies before applying a separate authorized change.                              |
| `DOCS_REFACTOR_CONFLICT`          | Candidate edits overlap or cannot preserve an existing document's identity. Separate conflicting edits or resolve the destination before replanning.                                      |
| `DOCS_REFACTOR_DYNAMIC`           | A spread, computed property or other dynamic declaration needs manual review. Update the owning source explicitly, then preview again.                                                    |
| `DOCS_REFACTOR_INPUT`             | A move, rewrite or refactor argument is invalid in the captured project. Correct the source and destination values at the reported input.                                                 |
| `DOCS_REFACTOR_LINK`              | The candidate edit would leave an unresolved or broken link. Repair the owning source link or add a valid redirect and rerun the preview.                                                 |
| `DOCS_REFACTOR_NAVIGATION_REVIEW` | The refactor cannot safely rewrite the navigation definition automatically. Review and edit its named placement source before applying.                                                   |
| `DOCS_REFACTOR_READ_ONLY`         | The referenced bytes belong to a generated or otherwise read-only source. Edit the owning input, or preserve access using a reviewed redirect.                                            |
| `DOCS_REFACTOR_RECOVERY`          | An outside edit blocked automatic rollback. Inspect the refactor journal and manually reconcile its reviewed bytes with the current files.                                                |
| `DOCS_REFACTOR_TEMPLATE`          | The move changes the inherited template. Review the destination folder's defaults and update the candidate or location before applying.                                                   |
| `DOCS_REFACTOR_UNRESOLVED`        | The proposed refactor introduced an unresolved reference. Correct the target or remove the dependency before applying it.                                                                 |
| `DOCS_WRITE_CONFLICT`             | The target bytes or filesystem state no longer match the reviewed write. Inspect the current file and regenerate the candidate before applying.                                           |
| `DOCS_WRITE_FAILED`               | The host could not complete the source write. Check the reported path and underlying filesystem error, then inspect the result before retrying.                                           |

> `DOCS_PLAN_STALE` If another author edited a page after your preview, rerun the original command without `--apply`. Compare the proposed changes before using the new review hash.

If validation succeeds but deployment fails, run `docs verify` on the built revision. Check that the upload contains the active publication's files and that the host mounts the configured URL prefix. For missing documentation in an installed dependency, run the query from the consuming project and compare the exact installed software and documentation versions.

## Publish an error reference [#publish-error-reference]

Group your product’s errors under H2 headings with explicit IDs in `content/catalog.md`. Each table row pairs an uppercase code in backticks with its cause and recovery. An optional block quote after the table gives a worked example for that code.

```md
## Export [#export]

| Code           | Cause and recovery                               |
| -------------- | ------------------------------------------------ |
| `EXPORT_EMPTY` | No rows match. Remove the date filter and retry. |

> `EXPORT_EMPTY` If the report ends before your first order, extend the date range.
```

Save the extension as `content/errors.extension.ts`.

```ts
import { errorReference } from "@docs-sdk-dev/core/authoring"

export default errorReference({
  scope: "errors",
  catalogs: [{ source: "content/catalog.md" }],
})
```

Build and open `/errors/export/#export-empty`, or read the `error:errors/export#EXPORT_EMPTY` fact with Reader. Set `dimensions` on each catalog entry for releases or languages with different instructions. The CLI’s `docs error` command covers Docs SDK’s own diagnostics only.

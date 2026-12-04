# Context-driven documentation

The baseline was `5b93b96c`, the Framework 2.0 merge. Framework is a project preference with Solid as the official site's default. A reader can select Solid, React or Next without changing the logical document identity, its canonical route, its edition dimensions, or the project navigation hierarchy. The shared URL expresses this choice with `ctx.framework`. The official Site places Framework beside Language in the desktop header and groups both in the mobile menu. Site reuses the existing scoped preference store so links, navigation and hydration can use the same selection. A project can limit a selector to its participating products through Dimension presentation.

## Architecture audit

| Area                    | Framework 2.0 baseline                                                                                                                                               | Context-driven publication                                                                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dimension and Context   | Reader validates finite values, separates edition identity from preferences, and computes scope and compatibility. Web binds a published Context key to a Dimension. | Framework uses the project preference, URL, persistence and presentation contracts. A page can declare preference availability.                           |
| Persistence             | Reader and Web already handle scoped records, overrides, migrations and synchronous or asynchronous host adapters.                                                   | Site reuses the project key and preference lifecycle across pages.                                                                                        |
| Variant resolution      | Reader has a specificity resolver for semantic facts, and examples already resolve sparse variants.                                                                  | Authored conditional groups compile through the existing projection path. Reader resolves the selected projection and reports missing availability.       |
| Semantic Content        | Core builds stable entities, section digests, relations and provenance from compiled documents.                                                                      | The selected document or section has a contextual semantic variant and portable artifact. Logical entity IDs remain stable.                               |
| Documents and Views     | Site and native hosts consume compiled documents or the Reader's sealed Markdown and headings through Framework 2.0.                                                 | Shared composition selects Markdown, compiled body and outline by explicit Context.                                                                       |
| Source and templates    | Node discovers views, Context declarations, templates, source providers and extension resources.                                                                     | Conditions can use declared finite preference values. Existing authoring, source provenance and section compilation continue to apply.                    |
| Components and Examples | Registration, runtime and source verification already use semantic example IDs and variants.                                                                         | Official examples resolve native modules and matching source under the same framework assignment. A client-side Next projection can explicitly use React. |
| Islands                 | Web owns demand loading, preloading, mounted instance disposal and asynchronous cancellation.                                                                        | The existing scheduler and framework adapters run the selected variant. A Next-specific App Router example executes in the Next application.              |
| Navigation and Outline  | Reader and Web consume named trees and calculate adjacent pages and outline from compiled sections.                                                                  | Applicability prunes destinations and emptied groups before previous and next are calculated. Heading reads and outlines use the selected projection.     |
| Search and Agent        | BM25, Site's static sharded index, CLI/MCP operations and the pinned Reader already share published evidence.                                                        | Search ranks eligible framework and shared records. Explicit-context Markdown and excerpts use the same section and heading data.                         |

The [Framework 2.0 architecture](./framework-2-architecture.md) defines the package boundaries. The [Context and preview acceptance](./context-preview-acceptance.md) covers the inherited scheduler, bridge, and example isolation behaviors.

## Authoring and delivery

Use conditional groups for optional or differing sections in shared Markdown or MDX. A branch's attributes combine across Dimensions. Whitespace-separated values accepted by one attribute are alternatives. An unqualified `When` is shared fallback, and incomparable overlapping branches are a build diagnostic.

```mdx
<ContextContent>
  <When framework="react" database="postgres">

Use the React and Postgres configuration.

  </When>
  <When framework="react next">

Use the React client configuration.

  </When>
  <When>

Use the shared instructions.

  </When>
</ContextContent>
```

A whole page can declare `availability: { framework: next }` in its frontmatter. The route stays addressable so a direct visit can present the requirement and offer a way to switch. The default Agent index and search only include pages applicable in the default context. It is also valid to publish ordinary Markdown or native content without a framework assignment.

A static publication inventories each contextual Markdown file and heading range. The default HTML and canonical URL retain stable edition paths. Node can negotiate Markdown using the page URL and its explicit Context. A JavaScript-enhanced static host resolves the shared URL from public contextual artifacts. Use the contextual Markdown link or a Reader operation for static clients that do not run JavaScript.

```sh
docs read '{"scope":"framework","id":"hosts"}' --context '{"framework":"react"}'
docs context 'how do I add a host' '{"framework":"react"}'
```

For MCP, send the same `context` map with `docs_read`, `docs_search` or `docs_context`. The Reader supports a direct `openDocs(...).withContext(...).read(...)` in independent consumers. Requests carry explicit Context independently of browser persistence.

## Example variants

A registered example keeps one ID across the three reading contexts. Each variant supplies the module and source that will run. A variant can also declare an execution environment and registry package names through `setup`. The existing package-manager formatter generates the installation command for the selected package-manager context.

```ts
setup: {
  environment: "Browser with React JSX",
  packages: ["react", "react-dom", "@docs-sdk-dev/react"],
}
```

Open an example's Code view to inspect its selected files and installation command. Example verification receipts record the exact checked software versions. In the official guides, the Next.js selection uses React for client-compatible examples. The separate App Router application exercises the Server Component and Server Action in their native environment.

## Verification and supported boundaries

`node --import tsx --test tests/context-driven-projection.test.ts` builds and serves a temporary Node Site publication. A package installed in the fixture supplies the database preference through an explicit Extension activation. The tests verify combined selectors, sealed Markdown and heading reads, selected outline, directory navigation availability, contextual semantic facts, MCP Markdown and ranking, and HTML and Markdown over HTTP. They also verify that an invalid framework or a request for an inapplicable framework-specific page returns an unavailable Markdown response, and that a change isolated to alternate prose updates the logical edition’s translation digest.

The finite branch expansion is bounded per document. Context preferences select among public artifacts. Authorization remains a separate publication boundary. A static bundle delivers its default projection before browser code can read a shared query or local preference. Next Server Components and Server Actions run only in a Next host. Site can link to that application when it is available.

## Official-site acceptance

- The production static build contains 574 documents, including 287 English and Simplified Chinese pairs and 104 source files that publish contextual prose. Official coverage reports 37 component guides and 2,288 declaration anchors.
- Local Chromium verifies three reading choices, explicit share URLs, persistence across page changes and reload, canonical URLs, Markdown selection, and Next-only navigation and search. The selector was exercised at desktop and mobile sizes. The reference suite verifies selected native modules, matching source, package-manager installation commands, lazy activation and retry.
- The actual Node Site responds with selected HTML and negotiated Markdown for all three framework values. With JavaScript disabled, different explicit queries deliver different bodies. With JavaScript enabled, hydration keeps the request-selected React body without fetching a second HTML page.
- The separate Next App Router production suite exercises request and static routes, Server Components, the real Server Action POST, and native client interaction. The official site links to the runnable fixture and explains the host requirement.
- Official and playground retrieval each pass all 25 pinned citation checks. The documentation contracts and official site audit pass.

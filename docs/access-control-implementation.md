# Access control implementation

The [Access Control & Auth Integration RFC](https://chatgpt.com/space/page_7f1d67329bb881919442d0c223ef80c9) extends the published documentation model. `defineAccess` belongs to Core. Node captures the trusted policy and content inputs, and resolves a fresh session for each protected request. The existing Reader keeps its data-only contract and consumes the selected publication.

## Boundary

The compiler carries each access declaration with its resource. Site, Publication, Collection, Document, Edition, Section, Block and Asset restrictions accumulate. The dependency plan keeps original policy resources when a consumer includes a protected edition or section. Attached assets follow their content or explicit asset policy. Public output and each request independently derive the allowed document tree, facts, navigation, outline, Markdown projections, search statistics and graph from the same plan. Policy functions and the private input never enter those projections.

Site's public directory can be served statically. The matching private directory contains the trusted render inputs and authorization module. An access-enabled development server uses the request boundary and hides authoring tools. Native Frameworks use a separate revision-bound private publication and the same request view. Next public routes retain ISR. Its protected route has an explicit request boundary, skips private prefetch, and returns private no-store API and asset responses. The browser history guard revalidates protected pages on restoration.

## Acceptance

| Scenario | Checked behavior |
| --- | --- |
| Zero-config public Site | An ordinary Markdown directory rendered through SSG, and the official public Site built. |
| Whole-site and mixed Site | Node served real requests with member, paid and staff sessions. Anonymous users reached the login route, API requests received an authorization response, and entitled accounts received protected HTML. |
| Fine-grained and transitive content | Authoring tests cover Markdown, MDX, JSON, the Content API, template inheritance, source aliases and exact edition references. The Site test checks public files and a cross-document transclusion with a protected block. |
| Tenant isolation and revocation | Site and Next served different tenants from the same publication. The same cookie stopped granting reads after revocation. Tests exercised HTML, JSON, Markdown, attachments and cache validators. |
| Search, Graph, Agent and MCP | Real request handlers queried the authorized publication. Search and resource enumeration returned only visible entries, and private titles and markers were absent from public files. |
| Solid and React | The embedded host reused a request-authorized Reader and the host session. Solid SSR and React SSR exercised the same compiled view, including search and graph. |
| Next | A standalone, production-built deployment outside the repository served public ISR and protected routes. The browser test checked emitted public HTML, RSC and client assets. An independent static export was refused by Next at its request boundary. |
| Vercel preview | Verified integration commit `6c108a6b`, including the Access Control changes on current `main`, built on Node.js 22 with the CI-pinned Bun 1.4.4. The public guide returned `200` with `x-vercel-cache: PRERENDER`, and public Markdown returned `200`. Anonymous protected HTML, Markdown and the attachment returned `404` with private no-store headers. An anonymous search returned no paid matches. The preview used the existing Vercel deployment protection and had no application session store. [Preview](https://docs-sdk-next-preview-b9mmfpls1-leosoutheys-projects.vercel.app/guide/start) |

Site's protected HTML uses its server-rendered shell and portable projections. The default protected Site page omits client islands and uses server-rendered search and account actions. Nested restricted directives and nested structured access declarations fail closed. Wrapping the enclosing block or defining a semantic section gives the restriction a supported boundary. Custom static delivery adapters need an access-aware host to publish a restricted project. Local source and contract tooling stays within the author’s filesystem boundary. The HTTP MCP endpoint evaluates the caller’s view of the published graph.

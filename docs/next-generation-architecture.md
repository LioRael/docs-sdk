# Next-generation Architecture, Documentation Dependencies & Competitive DX RFC

**Decision date:** 2026-12-01. **Implementation baseline:** private repository main, `58f5faa4d2445fb8d58d0a70a4819ac8691c933f`. **Positioning:** Documentation, as composable as software. Write it. Import it. Compose it. Ship it. Verify it.

## Continuity and scope

The Space's product vision, SDK/Site/Framework layering, Runtime v0.2, Template System, ecosystem audit, Example Runtime, DX refactor, Theme and Content Foundation v0.3 remain design inputs. This decision supersedes the compiler-first identity and the default full operation catalogue. The Lenso audit is historical migration research. Only independent fixtures qualify for this round. Solid 2 remains the first-party framework. UI SDK owns interactive behaviors, primitives, parts, actions and accessibility. A new default visual design requires separate review.

## Architecture audit and decisions

| Area on main | Decision and user-visible effect |
| --- | --- |
| `core/model`, `semantic`, `edition-model` | Keep identity independent of path and placement. Share exact and compatible resolution with explicit ambiguity. Identity, Content, Context and Reference are the minimal vocabulary. Read, Resolve and Compose are the consuming operations. |
| `core/content`, `template`, `collection-view` | A Module publishes reusable content, exports and requirements. A Template owns shared structure. A View selects and places content. Preserve fragment slots, overrides, context, origins and explicit projection loss. |
| `core/document-reader` | Its subpath currently installs twelve parser/serialization dependencies; heading reads parse section Markdown at query time. Give the portable consumer its own install boundary. Produce indexed heading artifacts and verify targeted bytes at read time. Keep old publications readable. |
| `reader`, `artifacts`, `cli/publications` | Reuse inventory digests, pinned hosts, historical reads, guarded rollbacks and per-file verification. Export aliases are stable names for existing identities. Public compatibility checks follow the alias and context across releases. |
| `core/providers`, TypeScript, OpenAPI, `cli/example-runtime` | Keep compiler and extractors on producer side. Relate facts to provenance, provider receipts and check-specific evidence. Data-only reads never execute package entry points, config or examples. |
| `impact`, `dependency-impact`, `projection-cache` | Use existing semantic edges and context selection for reverse impact. Inputs include toolchain, provider reads, options and source revisions. Compare clean vs incremental output bytes; benchmark time separately. |
| CLI operations, MCP, bundled skill | Lead with Context and Check. Use native files for ordinary edits. Keep transactions and advanced publication tools discoverable on demand and preserve permission checks. |
| Site and Framework | Share runtime, editions, origins and snapshot across navigation, search, examples, copy and Agent output. Site owns static HTML, SEO and first-party UI. Development Inspector exposes source, version, usage, checks and impact from the same publication. Keep it outside the production client. |

## Distribution and linking contract

Markdown alone remains a valid input. Public exports can grow independently of file layout and site routes. Only a producer opts into distributing data. Embedded ships data in the software package; Sidecar separates data acquisition; Remote discovers a version-pinned static HTTP publication. The software package can advertise metadata with zero runtime dependencies. A package.json extension is an SDK convention. npm, Git, workspace links and static hosting retain distribution ownership.

Start resolution at the actual importing location; record the installed software name and version, public export and inventory digest. Resolve every integration requirement from that location. A missing identity, conflicting pin, unsupported context, absent proof and multiple applicable candidates must be distinguishable. Search discovers candidates; deterministic resolution decides applicability. A verified content hash authenticates bytes against the expected pin; authority comes from the host supplying that pin and access. Never treat a content filter as authorization.

## Optional capabilities

- **Upgrade.** Compare two explicit dependency snapshots, trace public references and affected examples/sources. Distinguish confirmed usage, unrelated changes and unchecked scope. Leave rewriting to codemods or the host Agent.
- **Overlay.** Compose existing slots and overrides with owner, upstream pin, constraints and explicit precedence. Pin drift or competing replacements require a diagnostic before applying.
- **Lock.** Capture resolved software and publication revisions, integrations and overlays on request. Replay by checking the same inputs. Plain Markdown projects require no lock.
- **Point-of-need.** Address documentation by CLI command, error, feature, context or source reference from any authorized host.
- **Integration.** Third parties can ship Guide/Recipe exports with an intent, software constraints, required exports, examples and evidence. Resolve actual installed dependencies, then consume a pinned guide. Report gaps for missing, inapplicable or ambiguous guides.
- **Evidence.** Keep extracted facts, human assertions, unverified content and checked facts distinct. A check identifies its subject, content digest, software version, validator and environment. Revalidate when any changes. Scope success to the checked subject.
- **Feedback.** Structured local documentation gaps record failed references, unavailable versions/examples and dependency conflicts. Export is explicit. No default telemetry.

## Phases and acceptance

0. Audit current main and existing design, measure costs, reduce default Agent surface.
1. Package a standalone runtime; publish, discover and consume portable public exports from standalone projects by sidecar and remote. Check integrity, relocations, edition conflicts and historical releases.
2. Link by install location; demonstrate two software versions and a third-party recipe joining two independent libraries. Deliver upgrade and overlay diagnostics against explicit pins.
3. Verify scoped evidence, replay a docs lock, expose local gaps, validate clean/incremental parity and improve hot reads.
4. Exercise context across the Site and Inspector, navigation, search, mobile, accessibility and migration preview. Verify a no-config Markdown-only build.
5. Run Fumadocs native, Fumadocs + SDK, Site + file tools, Site + Context/Check, and a Context7-assisted strong baseline. Reuse the same corpus, tasks, model, budgets, cache policy and grading. Record misses, erroneous edits, tokens, elapsed time, setup, build cost and reading task outcomes. A 50% reduction is an experimental target.

Acceptance also requires changing a real software API, checking affected documents/examples against both releases, headless consumption with no Site, and a no-config Markdown-only Site. A passing unit suite alone does not establish competitive adoption or reader preference.

## Resource budgets and reproducibility

Budget zero compiler/parser, UI, CLI and MCP runtime dependencies in the standalone document reader. Fetch only the requested export's metadata and content for a pinned read. Verify affected shards against trusted digests; exclude host authorization from public cache keys or scope caches to an authorized host. Budget two default MCP tools. Report actual npm install size and package count, gzip browser code, fresh-process startup/RSS, bytes/read count, exact results, incremental and clean build results and search latency. Measurements must name the commit, command, corpus and warm/cold conditions.

Baseline on main, single local runs with Bun's frozen lock: `bun run bench 1000` read 1,000 exact sections in 0.50 ms (in-memory benchmark), ran 100 queries in 85.47 ms. `bun run bench:site 100 1000` measured 1,074 documents at the larger size: 1,512 ms same-input full publish, 1,560 ms warm rebuild, 1,559 ms one-page rebuild, RSS 950.3 MiB. A one-page change reused 1,131 of 1,132 semantic shards. These measurements establish the starting point, not an improvement claim.

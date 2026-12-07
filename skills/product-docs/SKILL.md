---
name: product-docs
description: Build, review, improve or maintain a product's documentation with Docs SDK. Use for new manuals, onboarding and guides, API or CLI references, component libraries, documentation audits, and precise updates after product changes. Choose native Docs SDK capabilities by reader need and verify the published result.
---

# Product documentation

A reader should be able to do something with each page: complete a task, understand a decision, resolve a problem, or find a fact. Start with the product and the reader's next action.

**Use every applicable capability, not every available capability.** Start with the project's conventions and plain Markdown. Generate facts that already have an authoritative source. Share repeatable structure with templates and structured content. Use dimensions for real reader choices and render the actual component when behavior matters. Compose existing Docs SDK and UI SDK building blocks before adding custom infrastructure.

## Evidence before prose

Read the relevant public exports, types, schemas, tests and existing pages. Run the product or example when behavior matters. Establish the target audience, task, supported release, defaults, limits and failure paths. A README is a lead. Public imports, commands, documentation and release evidence establish what can be promised. Keep internal symbols and unreleased behavior out of stable instructions. Resolve contradictions against the target release and say which facts remain uncertain.

Use the consumer's lockfile, installed declarations and local CLI help to confirm Docs SDK syntax and support. Start with the installed package's manual when it ships one. Use `docs guide` and `llms.txt` for the installed CLI's command guidance. Use [official Docs SDK documentation](https://docs-sdk.dev/) for the matching release where available. Check the installed behavior when site guidance or a Skill targets a newer version. Probe unfamiliar public imports and CLI options from the consuming project before wiring them into a page. For work that will be repeated across several routes, build one representative page with the required outputs first. Use `docs-site`, `docs-framework` and `docs-sdk` for technical detail if present. The same work can proceed with local package evidence and the relevant manual when this is the only Skill installed. Keep upgrades within the user's request.

## Workflow

1. **Discover.** Identify the reader, task, product evidence and delivery host. For an existing project, inspect the affected route, source and variants first. Expand only when the change crosses these boundaries.
2. **Plan.** Map needs to pages, sources and checks. For a multi-page or structural change, scan the capability guide for gaps as well as excess. Give each selected capability a reader need, a source of truth and an observable check. Preserve public identity and viable reading paths.
3. **Build.** Edit the owning source and follow existing conventions. Separate authored explanations and worked tasks from generated facts. Keep prose concrete, and remove filler, fabricated examples, repeated summaries and decorative components. Preserve valuable reasoning, constraints and recovery instructions.
4. **Verify.** Check product facts and real examples, priority task coverage, navigation and relevant variants. Use installed SDK diagnostics, scoped checks and the host build as applicable. Inspect delivered output for links, rendering, search, accessibility, agent-readable content and costs where the change affects them.
5. **Refine.** Fix observed problems and verify the affected outputs again. For one-page edits, keep the diff and verification proportional to the affected links, examples and editions.
6. **Deliver.** Name the changed sources and routes, observed results and gaps in verification. Finish when scoped checks pass or remaining gaps are explicit. Keep working notes and experiments outside the product tree.

## Open only the relevant reference

- [Product discovery](references/product-discovery.md) for public facts, user tasks, release evidence and a baseline.
- [Information architecture](references/information-architecture.md) for page ownership, navigation and edition strategy.
- [Writing](references/writing.md) for useful prose, examples and editorial review.
- [Capability selection](references/capabilities.md) for selecting native features and checking their effect.
- [Worked decisions](references/examples.md) for a small product, a component library, a CLI or API SDK, or an existing manual.
- [Validation](references/validation.md) for staged proof and delivery checks.
- [Maintenance](references/maintenance.md) for release changes, affected content and incremental repairs.

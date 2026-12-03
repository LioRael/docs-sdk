# Island resource scheduling

This implementation follows the [Cross-framework Island Preloading & Resource Scheduling RFC](https://chatgpt.com/space/page_3d64a532107c81918495d91dabec0e73). [Production benchmark and reproduction](island-resource-benchmark.md).

## Contracts and delivery

| Stage    | Contract                                                                                                                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Preload  | The published entry and static dependency closure supply module and style hints. The shared Web scheduler allocates a page budget, deduplicates document-wide requests and stops queued work when the view or variant changes. |
| Prepare  | Activation or an explicit trusted host call evaluates the existing loader. Preparation can share the in-flight loader promise and creates no component instance.                                                               |
| Activate | Existing activation modes call the existing adapter. An opted-in server preview is hydrated when its adapter, revision and markup match. The portable projection covers failed previews and works without JavaScript.          |

Component and example definitions carry the policy alongside the executable declaration. An example group inherits a policy by default, and each variant can override it. Existing activation modes still determine mount timing. Direct intent can spend up to 320 KiB of uncompressed estimates by default. General speculation uses 192 KiB, and low-priority work on a browser-reported 3G connection uses up to 64 KiB. Save-Data, offline and 2G suppress client speculation. A request-time Site response also honors Save-Data. Static head hints are bounded using the build-time candidate plan.

Solid Site projects publish a compact page graph from the Vite manifest. The graph follows static imports and records emitted styles and byte counts. Dynamic branches stay behind the runtime import. Visible content placement guides automatic head hints, while explicit eager declarations can request a hint for a known interaction. Next-page hints are drawn from the public publication and wait for navigation intent. React and Next use the same Web scheduler and the published Build Profile graph. Next keeps its native navigation and warms only a public preview plan through its optional app-route adapter.

Context variants eligible for early hints must be fixed by the published edition or a locked scope. A mounted host can warm the currently selected variant as Context changes. The scheduler cancels old queued work and retains deduplication for immutable assets in the browser document. Hosts own the URLs, request permissions and adapter selection. Authorization-gated delivery and sandbox paths remain subject to their existing access boundary.

Native bundling shares compatible framework modules resolved to the same installed runtime. Solid Site reuses its Solid runtime for native islands. A native React/Next host uses its own React runtime for host-loaded React islands. Independently built profiles declare external modules in their runtime contract. The containing application supplies those modules explicitly when compatible and preserves separate runtimes for incompatible builds or isolated realms. Bundler-managed imports without a stable published URL continue through their native loader.

## Verification entry points

- `tests/island-host.spec.ts` exercises an independent host, browser request reuse, explicit preparation, hydration, fallback and cancellation.
- `tests/site-island-preview.spec.ts` covers Site server previews and next-page hints.
- `tests/next.spec.ts` exercises Next production SSR/ISR, Context selection and access boundaries.
- `tests/island-preload.test.ts` covers byte budgets and policy inheritance.
- `tests/official-onboarding.spec.ts` exercises the published calculator in the [official rendering guide](https://docs-sdk.dev/framework/rendering/).
- The development Inspector shows the published route's resource closure, sizes and selected head hints. The host callbacks expose scheduling and lifecycle events without recording user content.

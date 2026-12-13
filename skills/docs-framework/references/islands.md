# Schedule island resources

1. Locate the component or example declaration and the host that publishes it. Keep each declaration beside its content or module and use the project's existing discovery or registration path.
2. Provide the Markdown or semantic fallback first. Open the production route with JavaScript disabled and confirm the fallback conveys the example's result.
3. Keep `preload: "auto"` unless a production trace justifies a specific trigger. Use `intent` for a preview readers explicitly open. Use an existing activation policy to control when the component mounts. A group of examples can inherit a preload policy and override it on a variant.
4. For a custom adapter, expose the authorized entry and ordered static dependency closure on the existing island loader. Use revisioned browser URLs and include byte sizes. Keep module import, mount and hydrate within the loader contract. On navigation or context changes, abort the old island lifetime.
5. Trace a cold navigation and a warm interaction in the production build. Check request start relative to activation, shared dependency requests, CSS timing and wasted bytes. Repeat with scripting disabled, with a constrained network and with the alternate Context selected. Check that an anonymous request to a protected route receives neither its markup nor its resource plan.

For a preview built from a captured resource, verify the portable Markdown fallback and the browser activation independently. A Site can configure the published module and fallback with `resourcePreview`.

See [Schedule island resources](https://docs-sdk.dev/framework/rendering/#schedule-island-resources) for strategy definitions.

Use the development Site Inspector to inspect the reason and raw size of blocking stylesheets, the native entry and the island dependency closure. Compare an ordinary route with the route that declares the feature. Start with the production HTML when a stylesheet loads unexpectedly. A native view or an annotated code block can select its own styles. Custom theme and extension imports can belong to the shared stylesheet. Measure both routes before changing a stylesheet's scope, and verify an in-place navigation as well as a full page load.

For a Site example, check the installed `ExamplePreview` contract before configuring `defineExample({ preview })`. Prefer shared reading preferences for related content. Use `localDimension` for an independent comparison, and set `group` only when compatible previews should share edited props. Verify a real interaction in each runtime and inspect network requests before and after switching. Supply `importFrom` only for an accurately serializable JSX call. Compare Usage.tsx with the controlled export and keep original files available. Use a sandbox for untrusted input. Shadow DOM isolates selectors only.

For a standalone Solid, React or Next host, use `mountPreview` from `@docs-sdk-dev/solid/content/preview` only if the app wants the complete Solid workspace. Import `@docs-sdk-dev/web/preview.css` on that route. For a custom UI use `mountPlayground` from `@docs-sdk-dev/web/playground` with the same trusted island loader. Choose the matching variant before invoking the loader. Dispose on variant changes and unmount. Verify a prop edit, Reset, a code-only view with no module evaluation and the original fallback after teardown.

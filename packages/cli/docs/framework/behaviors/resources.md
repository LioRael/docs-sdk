# Resource behaviors

## createPlaygroundStore

Import from `@docs-sdk-dev/web/playground`. Supply a getter for the example's source, export and control declarations. `values()` reads the current state, `serverSnapshot()` captures initial values, `set(name, value)` validates against the declared control, and `reset()` rereads the defaults. Unknown controls, nonfinite numbers and unlisted select choices are rejected. Subscribe to state changes and dispose the listener when the example unmounts. Solid's `createPlaygroundBehavior` and React's `usePlaygroundBehavior` adapt the store.

Edit the link label or switch its destination between Hosts and Components.

## createApiRequestBehavior

Import from `@docs-sdk-dev/web/api-request`. Pass the published endpoint description and `{ fetch, signal?, onInvalid? }`. Update fields through `set(key)(value)`. Use `parameterKey` or `credentialKey` for the correct stable field names. `buildRequest` forms the URL, headers and body. It encodes path values, omits empty optional values, validates JSON and omits a body on GET or HEAD. Required form controls still need the host's field validation. HTTP error codes remain readable responses; a failed transport yields the configured request failure message.

`snapshot()` reports field values, pending state, status text, any result and body error. A new send aborts the old request, and an aborted request cannot overwrite the newer result. A host signal or explicit `dispose()` ends the active send. `fetch` receives credentials omitted and cache disabled. The host must authorize its endpoint and supplied headers. Keep credential values in local form state.

The form reads GET /manifest.json and reports the HTTP status and response text.

## resourcePreviewPlan

Import from `@docs-sdk-dev/web/resource-preview`. The helper pairs a trusted compiled preview path with the resource's runtime and publication metadata. Use `resourcePreviewCandidates` to enumerate eligible plan candidates as the document changes and `resourceIsland` to obtain the JS/CSS dependency closure for a preview. Use these when a host supplies its own resource URLs and preview controls.

## mountContentIslands

Import from `@docs-sdk-dev/web/islands` for custom hosts. Give it a scoped surface, trusted registered loaders and an abort signal. Policies cover visible, idle, eager, interactive and explicit activation. Opening a preview calls the registered loader and passes the declared props, context access and lifetime. Mount a compatible server preview with the matching adapter; leave the portable fallback on an incompatible or failed path.

`defineIslandAdapter` and `createIslandLoader` connect each framework's module to a common mount contract and a disposer. `activateContentIsland` requests activation for a specific wrapper. Isolate lifetimes when a parent document swaps context or route, so stale loaders cannot mount into the next instance.

## createIslandPreloader

Import from `@docs-sdk-dev/web/islands`. Pass the document, a lifetime signal and optional budget and `onEvent`. Call `watch(wrapper, resource, policy, activation)` on declared resources, or `preload(resource, reason)` with an explicit reason. The browser queue deduplicates a revision's files, enforces concurrency, byte and request budgets, and declines speculative work on constrained connections. A matching intent can warm the chosen resource before activation.

`selectIslandPreloads` is the producer-side selection for server hints. `createIslandPreloader` schedules optional browser hints. A skipped or failed hint does not disable the normal activation path. Supply the browser's final resource URLs and ordered static dependency closure.

[Resource scheduling and activation policies](../rendering.md#schedule-island-resources).

## createPlaygroundBehavior

Import from `@docs-sdk-dev/solid/content/playground` within a Solid owner. The adapter exposes reactive `values`, `set` and `reset` over the declared controls. Importing `createPlaygroundBehavior` from React's content entries yields the Web Foundation store constructor instead.

## usePlaygroundBehavior

Import from `@docs-sdk-dev/react/content/client`. Pass normalized control metadata to get the reactive prop values and validated `set` and `reset` actions. A changed controls object starts another store, so keep the same declaration while its preview stays mounted.

## useApiRequestBehavior

Import from `@docs-sdk-dev/react/content/client`. Pass the endpoint metadata and stable transport settings. The hook returns `{ request, state }`, subscribes to the shared request behavior and disposes it when that behavior leaves the React tree.

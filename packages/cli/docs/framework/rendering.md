# Embed documentation in a Solid application

For React or Next.js, start with [Choose a Web host](hosts.md).

Use the Framework when your application owns routing or a help panel needs to share its host's navigation. The example uses `@docs-sdk-dev/solid`. For earlier runtime entry points, see [package compatibility](../reference/compatibility.md). Build the documentation once. Give the Solid runtime the manifest and a function that reads publication text, or pass a pinned Reader adapter. Keep source discovery and compilation out of the browser bundle.

```ts
import type { Manifest } from "@docs-sdk-dev/reader"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"

export function embeddedHelp(manifest: Manifest,
  readText: (path: string) => Promise<string>) {
  return createDocsRuntime({ reader: { manifest, readText } })
}
```

Pass the runtime to `DocsProvider` and use `DocsPage` for the full reading experience. You can also compose the title, content, and outline, or use runtime search directly.

When the integration needs host routing, access control, or verified preferences, use `createDocs({ publication, host })` from `@docs-sdk-dev/web/application`. On the server, `docs.forRequest(request)` gives you an authorized view pinned to one revision. Call `scope.dispose()` after serving the request.

With `runtime.resolvePage({ identity, context })`, you can display a title, inspect a page's capabilities, or resolve its edition from the manifest. Call `page.read()` when you need the content, or `page.read(section)` for a single section. A page missing from the authorized view resolves to `not-found`.

## Render a guide on the server

Build the publication when the docs change. In your Solid application's request handler, map the URL to a document identity and return a 404 if the publication has no matching guide. Render the matching guide inside the host layout and return the HTML. Check the route with `curl` and look for a sentence from the guide in the response body.

The [embedded Solid example](https://github.com/LioRael/docs-sdk/tree/main/examples/embedded-solid) includes a server entry in `src/server.tsx`. Its `renderHelp` function uses Solid's `renderToStream` with the publication manifest, a text reader and the requested identity.

## Bind a choice inside a guide

A preference can select instructions within the current page. Declare its available values once, then use the same context key on related tabs. For example, configure `preferences.runtime` with `values: ["node", "browser"]`.

```mdx
<Tabs context="runtime">
<Tab value="node">

Resolve the installed package from the consuming application.

</Tab>
<Tab value="browser">

Read the publication from its deployed URL.

</Tab>
</Tabs>
```

Use a dimension when the choice selects a distinct document edition. Use a context binding when several controls need to read or update a shared value. Declare writable keys and grant the participating components access with the [context API](../reference/api/core-context.md).

## Add interactivity

Keep prose and code available as static HTML and Markdown. An island mounts an interactive example at its declared location. Give custom content a portable projection so a CLI reader receives an explanation even when the island cannot run. For a whole-site layout, compose the regions in `defineTheme`; individual renderers can specialize a content type without replacing the page shell.

### Pass a declared context value to generated content

This configuration builds a view whose two panels follow the same writable runtime key. A published reader can switch between them locally. Markdown readers get the panel selected for their context.

```ts
import { value } from "@docs-sdk-dev/core"
import { defineView } from "@docs-sdk-dev/core/authoring"
import { content } from "@docs-sdk-dev/core/content"
import { defineContextKey } from "@docs-sdk-dev/core/context"
import { defineConfig } from "@docs-sdk-dev/site/config"

const runtime = defineContextKey({
  id: "runtime", values: ["node", "browser"], default: "node", writable: true,
})

export default defineConfig({
  site: { context: { keys: [runtime], grants: { Tabs: { read: ["runtime"], write: ["runtime"] } } } },
  views: [defineView({
    id: "read-help", title: "Read the help article",
    content: [content.tabs({
      bind: value.bind(value.context(runtime)),
      items: ({ context }) => context.options(runtime).map(choice => ({
        value: choice, label: choice,
        content: content.paragraph(choice === "node" ? "Read from an installed package." : "Fetch the published bytes."),
      })),
    })],
  })],
})
```

The publisher evaluates the branch content. Grant write access to the component that actually changes the key. Several placements can bind to that same selection.

### Mount a small island

For a retention guide, let readers calculate storage for their own number of days. This live example keeps the seven-day estimate visible until you open the calculator.

For seven daily backups, allocate 56 GB.

Declare the calculation beside its browser module, then include that declaration in the project’s existing components list.

```ts
import { defineComponent } from "@docs-sdk-dev/core"

export default defineComponent({
  name: "StorageEstimate",
  props: { dailyGB: { type: "number", required: true } },
  markdown: ({ props }) => `For seven daily backups, allocate ${7 * props.dailyGB} GB.`,
  web: "content/examples/_components/storage-estimate.tsx",
  preload: "intent",
  activation: "interaction",
})
```

Place the interactive control in `content/examples/_components/storage-estimate.tsx`.

```tsx
import { createSignal } from "solid-js"

export default function StorageEstimate(props: { dailyGB: number }) {
  const [days, setDays] = createSignal(7)
  return <label>
    Days to retain{" "}
    <input type="number" min="1" value={days()} onInput={event => setDays(Math.max(1, event.currentTarget.valueAsNumber || 1))} />{" "}
    <output>{days() * props.dailyGB} GB</output>
  </label>
}
```

Write `<StorageEstimate dailyGB={8} />` in an MDX page. Build the site and test it with JavaScript disabled: the seven-day estimate should still read “56 GB”. Enable JavaScript, open the calculator, and set the number of days to three. The control should show “24 GB”.

### Schedule island resources

An island first publishes its portable content. **Preload** sends browser hints for the published JS and CSS. **Prepare** imports the module when the activation path needs it. **Activate** mounts the instance or hydrates a compatible server preview. The example above downloads on pointer, keyboard or touch intent and evaluates when you open it.

| `preload`       | When the browser receives hints                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auto`          | Follows the activation pattern. Visible islands warm near the viewport, idle islands warm in idle time, and interactive or manual islands warm on intent. |
| `eager`         | Starts at the earliest point the host can supply the published resources.                                                                                 |
| `near-viewport` | Watches ahead of the visible activation threshold.                                                                                                        |
| `idle`          | Uses browser idle time where available.                                                                                                                   |
| `intent`        | Starts on pointer entry, focus or touch.                                                                                                                  |
| `none`          | Loads through the normal activation path only.                                                                                                            |

Set `preload` on `defineComponent`, `defineExample`, or an individual example variant. A group policy supplies the default for its variants. Start with `auto` and use `eager` for a small, measured first-screen interaction. Static and never-activated components keep their portable output. A browser can skip speculation when data saving or a slow connection is detected. Activation still works.

For a custom host or adapter, pass the ordered static dependency closure through `createIslandLoader(adapter, load, { resources })` from `@docs-sdk-dev/web/islands`. Supply the publication revision and each resource’s final browser URL, kind and byte estimate. Resolve resources from the authorized view for each route or context. A loader without a published graph still activates normally. A trusted host can explicitly evaluate the module without mounting by calling `prepare(wrapper)` on the controls returned by `mountContentIslands`. Use `onPreload` and `onState` to observe scheduling, preparation and activation. Serve content-addressed assets with consistent CORS and cache headers. Keep dynamic branches and sandbox internals behind their existing activation boundary.

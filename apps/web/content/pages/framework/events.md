---
dimensions: { locale: en }
description: "Observe documentation actions and publication outcomes through a typed, opt-in event channel."
---

# Documentation events

Enable a build observer with an extension. A handler receives a versioned event and an abort signal. In this example the host logs an artifact receipt when publication has succeeded.

```ts
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "local/receipt",
  version: "1.0.0",
  events: {
    "publication.completed": async ({ data }, signal) => {
      if (!signal.aborted) console.error(data.buildRevision, data.inventoryRevision)
    },
  },
})
```

Keep build handlers in a trusted `.extension.ts` file. They run after project configuration loads. Publication completion is emitted after activation of the sealed revision. Subscribe to `document.changed` to compare public document variants with the previous verified publication. The initial build and access-controlled builds omit document change events. Build completion also waits for the build caches to be saved. A handler failure is isolated from publishing and from other handlers. Keep handlers short and observe cancellation when forwarding events.

## Connect a client or server

Create a channel in the scope of your host. Use `subscribe` for a sink with an optional filter, or `use` for a map of named handlers. Each returns a function that unsubscribes and signals cancellation to ongoing work.

```ts
import { createDocumentationEvents } from "@docs-sdk-dev/core/events"

const channel = createDocumentationEvents("client")
const unsubscribe = channel.subscribe(
  (event) => console.log(event.name),
  (event) => event.name === "document.read",
)

const documentVisit = {}
await channel.emit(
  "document.read",
  { subject: { document: "document:guide/start", revision: "r1" } },
  { visibility: "public", once: { scope: documentVisit, key: "guide/start" } },
)
```

Use the same visit scope during hydration and incremental mounts. Create a new scope after committed navigation. The Web Foundation's `documentationReading` helper emits a page visit and accepts section IDs from an existing outline observer. Framework search views and feedback behavior accept an optional `events` binding. Search events omit the query and feedback events omit the submission. Search result identity can be supplied by a host that knows the public document revision.

Build extensions stay in the trusted build process. Set up client or server subscriptions explicitly where you own their runtime. A Site theme plugin can export `documentationEvents(root, signal)` from its sibling client entry. Return a public event binding and a subject resolver to observe committed product switches and successful code and page copies. Copy events include the format without clipboard content. The Site suppresses these bindings for request-authorized pages. Framework hosts can observe successful `CopyButton` actions with `onCopied`.

Pass a public `events` binding to the local or remote MCP server to receive successful read and retrieval events. Retrieval events carry the publication revision without the query or results. Access-controlled HTTP MCP keeps its own request-scoped behavior.

Pass `exampleEvents` to a shared island host to observe activation and mount outcomes. A project using `docs verify-examples --allow-execute` can also subscribe to build-phase `example.run` and `example.failed` in an extension. Verification emits example names only for public projects.

Pass the document's existing semantic identity and context when public. Protected visibility suppresses delivery. For authenticated search with mixed visibility, mark the whole query as protected. Avoid passing session-derived dimensions to a public sink.

Docs SDK provides local dispatch. An external integration runs only when your host registers and implements a sink. [Event API reference](/reference/api/core-events/)

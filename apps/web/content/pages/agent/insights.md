---
dimensions: { locale: en }
description: "Turn public search misses and negative feedback into maintenance tasks and reproducible retrieval checks."
---

# Review documentation insights

To investigate a failed search without retaining the reader’s words, name a question your team has already reviewed. Choose the section that should answer it independently of the search results. Keep the question in the same format as [retrieval evaluations](/site/search/#keep-a-regression-question).

## Count public events

Create one collector per public build. Supply the public manifest and your own [events](/framework/events/) channel. Nothing is collected until the host subscribes or calls a counter explicitly.

```ts
import { createDocumentationEvents } from "@docs-sdk-dev/core/events"
import { createDocumentationInsights } from "@docs-sdk-dev/core/insights"
import type { Manifest } from "@docs-sdk-dev/reader"

export function monitor(manifest: Manifest) {
  const questions = [
    {
      id: "restore",
      question: "How do I restore a backup?",
      expect: { section: "section:guide/start#restore" },
    },
  ]
  const channel = createDocumentationEvents("client")
  const insights = createDocumentationInsights(manifest, { questions })
  const stop = channel.subscribe(insights.observe)
  return { channel, insights, questions, stop }
}
```

Pass the channel to the public search or reading behavior. Call `stop()` on teardown. The event channel suppresses protected traffic. Keep all private sessions and request-authorized manifests outside the collector. A search miss increments a total. If your application already knows which reviewed task failed, also call `insights.miss("restore", { visibility: "public" })`. This labels a miss, so avoid adding the two counts together. Unknown question IDs are discarded.

The feedback event records a submission. After accepting a vote in a public feedback adapter, pass its boolean outcome to `insights.feedback(subject, helpful, delivery)`. The subject identifies a published document and its build revision. The collector ignores unknown documents, stale revisions and protected delivery. It retains the public edition identifier and count. Reader-specific dimensions, submitted text and account IDs stay out of the batch.

For a known agent task, call `insights.agentQuestion("restore", delivery)` to count requests without storing prompts. When a tutorial check fails, pass `insights.stepFailed({ ...subject, section: "restore" }, delivery)` the published section ID. An unknown section cannot create a task.

## Review a batch

Save a JSON request containing `snapshot: insights.snapshot()` and `dataset: { schemaVersion: 1, questions }` as `insights.json` outside the public site. Run this in the matching built project.

```sh
docs insights "$(cat insights.json)" --json > review.json
node -p 'JSON.stringify(require("./review.json").dataset)' > regressions.json
docs eval regressions.json
```

Inspect `tasks` in `review.json`. A negative vote points to the affected edition. A failed example calls for reproducing it there. The CLI runs the reviewed questions against the published search index and includes attributed misses, failed retrievals and incorrect source citations in `dataset`. An empty dataset has no cases to verify. Rerun a nonempty dataset after rebuilding the repair. A batch from an older build needs that build for the initial review.

To prioritize a missing API guide, pass an approved `apis` list to the collector, count its public uses with `apiUsed` and pass the results of `auditReferenceCoverage` to `insights.report({ coverage })`. A used API needs an expected, missing coverage row to trigger a task. Pass public `derivations` rows to the same method for [stale edition reviews](/site/editions/).

## Host the counters

The [receiver example](https://github.com/LioRael/docs-sdk/blob/main/examples/insights/src/receiver.ts) accepts bounded aggregate batches. Mount it behind your own authorization, origin and rate-limit checks. Keep reports private. The example stores counters in process memory. Use `drain()` once per delivery window and merge each batch only once. Replaying a batch counts it twice. The SDK supplies no network destination or automatic upload.

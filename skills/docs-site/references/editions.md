# Review derived content

1. Use `docs derivations --status stale --json` to locate affected editions, then filter by document, dimension or context. Inspect missing and untracked results when adding a policy. Each source-to-target row carries the edition identities, context and source locations.
2. Compare the exact source edition with the baseline. For the official review procedure read just [Review and confirm a derivation](https://docs-sdk.dev/site/editions/#review-a-translation). Follow `docs explain TARGET` to update a generated page's source. Update each selected target and inspect the derived edition against all of its dependencies.
3. Run `docs check` and verify the affected routes or Markdown. Run `docs derivations plan` with the same target selection and pass the report’s `sourceReview` through `--source-review` to require unchanged sources. Review the batches before confirming. Limit the plan to reviewed editions.
4. Pass the plan's `review` value to `docs derivations confirm <review>` after validation and authorization to record the review. A stale plan requires fresh inspection. Confirm that the intended rows are current and include the generated `docs.derivations.json` changes with the content edits.

Configure a dimension policy to infer sources from file placement. Use `derivedFrom` to select sources explicitly and `derivedFrom: false` for independent content.

For a shared reading preference controlled by MDX Tabs, use the [bound Tabs recipe](https://docs-sdk.dev/sdk/context/#bound-runtime-tabs) or its [Chinese edition](https://docs-sdk.dev/zh-CN/sdk/context/#bound-runtime-tabs). A child Tab uses `value` and optionally `title` for display text; `label` is not a Tab attribute.

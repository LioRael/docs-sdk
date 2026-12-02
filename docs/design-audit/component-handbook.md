# One component handbook, from discovery to maintenance

The Runtime design §20 (source lines 162–175) runs against the installed declarations of `@ui-sdk/solid@0.1.0-beta.16` for Button, Dialog and Select. Two independent handbook editions start with identical library declarations. The test changes one declaration in v2. The edition names describe the fixture history. The React example demonstrates the Button click contract with React's native button, and the Solid example uses the actual UI SDK Button.

Run `bun run check` followed by `bunx playwright test tests/component-handbook.spec.ts --workers=1`. The consumer lives in `tests/fixtures/component-handbook`. It uses the standard TypeScript, example discovery, OpenAPI and GitHub Releases adapters. All ten documents come from one build. The harness copies the installed declaration files into temporary edition directories and never modifies the dependency.

| Runtime source | Requirement | Observation |
| --- | --- | --- |
| L165 | Discover | The package exports feed TypeScript extraction. Example discovery locates two native framework modules. The same manifest includes the two authored guides, API route and release note. |
| L166 | Model | Pinned semantic reads recover all three component IDs, Button's property and symbol, its version/framework, source path, line range and revision. A request for React-specific Solid declaration facts returns unsupported context. |
| L167 | Compose | The shared component template supplies Source and Props. A template extension places both examples in the Button reference. In v2 an authored page takes over Dialog and a section overlay extends Select with keyboard guidance. |
| L168 | Project | One publication inventory serves Solid HTML to Chromium and Markdown and manifest data to a pinned Reader. Both English and Chinese guide editions retain their declared identity. |
| L169 | Query | The exact v2/Solid Button property comes from the v2 declaration. After the source edit, v1 still resolves the old optional property and v2 resolves the required one. |
| L170 | Trace | The property traces to the Button declaration symbol. Its incoming relation identifies the Examples section. That section records dependencies on both discovered example entities and each resolves to the captured module source. |
| L171 | Change | Editing only v2 Button's public onClick declaration makes `docs impact` include its property ID. |
| L172 | Maintain | A reused development builder reports semantic entities, fragment projections and compiled examples. The warning from `docs check --changed` names the outdated v2 optional-property claim. The other edition and unrelated Dialog/Select Markdown stay stable. A fresh ordinary build produces the same inventory bytes. |
| L173 | Validate | Before the edit the Button example and contract checks pass. Chromium activates both native examples and clicks each counter. The Reader opens the OpenAPI operation and the release. Normal Site validation checks links and sources. |
| L174 | Evaluate | `docs eval` runs two authored questions about dismissing the list and activating the React example against the v2/Solid handbook. |

One local run published ten documents. The edit reused 31 semantic entities, compiled five, reused 26 Markdown projections and compiled one. It compiled zero examples. Both evaluation questions ranked the expected section first, yielding Recall@3 and MRR of 1.0. Dialog and Select do not declare native demos in this fixture. Their example-coverage warnings remain visible.

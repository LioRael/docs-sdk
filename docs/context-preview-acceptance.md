# Context and native preview acceptance

The [Context RFC](https://chatgpt.com/space/page_f8805d75a5848191af04507068061363) extends the [Hybrid rendering RFC](https://chatgpt.com/space/page_8f2bc59bffc881918da0ee401b046d0d). The fixtures below run against public package entries. The registered Site fixture builds authored content, generates template pages, runs its Vite build profiles and serves the resulting site to Chromium.

| Requirement | Consumer and observed behavior |
| --- | --- |
| §3 reads, writes and inheritance | Typed keys validate values. Derived keys cache declared dependencies. A child inherits parent updates and can own or lock selected fields. Failed batches roll back. Scoped grants restrict reads and writes. [Store tests](../tests/scoped-context.test.ts) |
| §4 dynamic semantic content and two-way controls | Two installation Tabs and a custom select stay synchronized. Changing framework regenerates the command in place. A locked Vue command inherits the package manager. Conditional content tracks the fields it actually reads and rejects implicit writes. [Browser fixture](../tests/registered-examples.spec.ts), [conditional projection](../tests/scoped-context.test.ts) |
| §4 cross-framework bridge | One React keyboard slider updates ordinary bound props in four mounted frameworks. Native React subscriptions, Solid signals, Vue refs and Svelte effects also read one granted controller. Browser navigation disposes active examples. [Native consumers](../tests/fixtures/registered-examples/site), [browser assertions](../tests/registered-examples.spec.ts) |
| §5 portable values | MD text, MDX Value and controlled ref expressions, native JSON blocks/attributes and typed template builders resolve entity fields, preserve provenance and escape generated text. The same protected grammar leaves inline code literal. Invalid fields, provider cycles and unauthorized bindings have located diagnostics. Included native fragment parameters are available to value descriptors. [Projection tests](../tests/value-reference.test.ts) |
| §§6, 8 sparse variants and scoped comparison | One registered example ID is selectable from a Markdown directive, an MDX placement and a typed template. Default SSR and Markdown resolve the publication context. Two placements can select Svelte and locked Vue simultaneously. Switching context disposes the previous preview and updates its portable fallback and lazy source view. An unavailable Vue combination displays its status. [Fixture routes](../tests/fixtures/registered-examples/content/pages/guide), [tests](../tests/registered-examples.spec.ts) |
| §§8–10 build-profile assets and generated examples | A trusted profile opts its named browser export into the preview contract. The CLI associates the executable, CSS and source with the emitting provider's fact and asset receipts. The runner mounts the materialized variant, loads its CSS and lazily reads the exact source bytes supplied to that build. The fixture runs an authored npm and derived Bun command. [Profile and transformer](../tests/fixtures/registered-examples/docs.config.ts), [browser test](../tests/registered-examples.spec.ts) |
| §8 host-owned runtime | A separate Vite app mounts a custom adapter, hydrates genuine React server markup while preserving the button node, mounts into Shadow DOM when the server adapter differs, prefetches on hover, manually activates and updates a preview, and aborts a pending mount. Never-activated content retains its fallback. [Independent host](../tests/island-host.spec.ts) |
| §8 isolated previews | A separate origin receives only granted JSON keys. Its CSP restricts scripts, framing and connections. The bridge validates both window and origin, rejects an unauthorized edition write and disposes listeners and the iframe. [Cross-origin browser fixture](../tests/sandbox-preview.spec.ts) |
| Hybrid §15.2 and §15.3 | A portable props schema generates native playground controls from scalar and enum fields. An independent React export receives live text values and resets. Controls and source references use the same registration paths as MDX and generated templates. [Consumer config](../tests/fixtures/registered-examples/docs.config.ts), [real controls](../tests/registered-examples.spec.ts) |
| §13 package boundary | An npm consumer installs the packed SDK outside the workspace. Its installed CLI builds Markdown and template previews and resolves project data. Node imports the installed context and adapter subpaths, computes scoped semantic content and verifies authorization. The standalone Reader package has zero transitive packages. [Tarball test](../scripts/test-pack.ts) |

## Cold Chromium requests

Run `node --import tsx scripts/bench-context-previews.ts 3` after `bun run check`. The fixture build took 1,662 ms on this machine. Each observation uses a fresh Chromium 159.0.8154.6 context and records the middle ready time of three runs. Ready means visible plain text, an unavailable status or a mounted native counter. The Solid case also presses the example's Run button. Response sizes are decoded bytes. Gzip is the sum of independently compressed script responses at level 9.

| Case | HTML bytes | Script requests | Script bytes | Gzip bytes | Selected example bytes | Other example bytes | Ready ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Zero-config Markdown | 6,725 | 21 | 247,246 | 94,748 | 0 | 0 | 61 |
| Native variant page, JS disabled | 12,564 | 0 | 0 | 0 | 0 | 0 | 34 |
| Solid | 12,564 | 40 | 353,123 | 136,201 | 538 | 0 | 206 |
| React | 12,564 | 42 | 572,026 | 204,300 | 597 | 0 | 143 |
| Vue | 12,562 | 42 | 416,522 | 161,267 | 426 | 0 | 135 |
| Svelte | 12,565 | 43 | 390,684 | 151,012 | 660 | 0 | 89 |
| Unavailable sparse variant | 11,003 | 35 | 340,921 | 130,963 | 0 | 0 | 87 |

The script counts all browser script responses, including the Solid Site shell and development reload client. It identifies example modules by unique fixture markers and validates each named framework adapter chunk against the selected framework. The source disclosure stays closed for these measurements. The browser tests separately open it and check its contents. Timings describe this local fixture and machine.

## Button guide imported from Notion

The [Button guide fixture](../tests/fixtures/notion-button/docs.config.ts) composes a Notion page, two bound package-manager controls and discovered multi-file examples in one published View. The [six-task browser test](../tests/notion-button.spec.ts) runs a recorded-format HTTP origin, the regular development server, Chromium and an independent pinned Reader.

| Reader action | Observed result |
| --- | --- |
| Change pnpm to npm | Both tab groups and the actual clipboard changed to `npm install @acme/button-react`. The URL and mounted React button stayed the same. Chromium 159.0.8154.6 had loaded 44 scripts before this action. It requested zero additional scripts. The producer made zero Notion requests during the action. The attached receipt records the startup scan count for each run. |
| Select the alternative React styling | The handwritten utility-class file mounted a visibly different button with the expected computed radius. The displayed source and clipboard matched the selected file's bytes. The producer invokes Tailwind CSS 4.1.18 on the selected module’s authored class and stylesheet. Chromium measures its generated 37px radius and the test checks the emitted CSS bytes. |
| Select Solid, then request Svelte | A genuine Solid component ran after activating its preview. The Svelte selection reported unavailable and removed the prior preview. On the same resource ID the producer separately explained a versioned source verification plan, materialized the authored Solid module and reported an unavailable Svelte target. |
| Compare local frameworks | The Vue placement remained locked while the other placement switched. Rapid Solid/React selection disposed the prior instance and ended with the React and Vue buttons mounted. |
| Rename the source page and edit nested content and example files | The next build retained the public identity. Updated Notion text, React code and CSS reached the page. The sibling page's Markdown was byte-identical. This live refresh performed five further Notion requests for a complete authorization scan. |
| Read the static output | The no-JS page and pinned Reader contained the default pnpm command, imported content and React projection. The Reader opened the sealed files directly. |

Rerun `bun run check` and `bunx playwright test tests/notion-button.spec.ts --workers=1`. Playwright attaches the request counts, active inventory revision and browser version as `notion-button-evidence.json`. The measurements cover this fixture and its injected Notion transport.

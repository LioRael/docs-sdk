---
dimensions: { locale: en }
description: "Show an interactive component preview, present its source and keep examples readable in Markdown."
---

# Use content components

Write an MDX page when an article needs structured instructions, comparable examples or a media transcript. Its component syntax describes content the compiler can project into HTML, Markdown and search. Start with [content syntax](/reference/syntax/) for the literal props and child shapes.

```mdx
<Steps>
  <Step>
    ### Build the site

    Run `docs build` in the documentation project.

  </Step>
  <Step>
    ### Inspect the publication

    Open `manifest.json` in the output directory.

  </Step>
</Steps>
```

| Reader task                         | Authoring component          | Authoring choice                                                                              |
| ----------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------- |
| Follow a procedure                  | `Steps` and `Step`           | Put one verifiable result in each step.                                                       |
| See a warning close to the action   | `Callout`                    | Keep the remediation next to the warning.                                                     |
| Compare snippets                    | `CodeGroup`                  | Give every fenced snippet a unique label.                                                     |
| Pick instructions by framework      | `Tabs` and `Tab`             | Use a declared preference when the choice should persist across relevant pages.               |
| Install published software          | `PackageInstall`             | Use literal package names or versions.                                                        |
| Browse related pages                | `Cards` and `Card`           | Give each destination a meaningful link label.                                                |
| Reveal supporting detail            | `Accordions` and `Accordion` | Keep prerequisites in the article where readers can find them immediately.                    |
| Inspect a layout                    | `Files`, `Folder` and `File` | Include only the files needed for the task.                                                   |
| Read dated changes                  | `Changelog` and `Release`    | Group entries by real releases and explain their impact.                                      |
| Look up typed fields                | `TypeTable`                  | Use literal field definitions. Link to the full contract where appropriate.                   |
| Follow audio or video               | `Audio` or `Video`           | Supply a transcript URL alongside the file URL.                                               |
| Show one snippet or a change        | `CodeBlock` or `Diff`        | Give the code its actual language and keep the full input needed to apply the change.         |
| Explain a formula or process        | `Math` or `Mermaid`          | Keep the expression or diagram source meaningful in the portable output.                      |
| Activate an authored example        | `Playground`                 | Reference a registered example with an explanation or source projection.                      |
| Explain an operation                | `APIReference`               | Reference a published OpenAPI entity.                                                         |
| Resolve a declared value            | `Value`                      | Bind a value with its declared context or data contract.                                      |
| Address or include another resource | `Reference` or `Include`     | Use its stable identity and check that the resolved source is available to the same audience. |

## Default component system

UI SDK owns controls such as Button, Select, Tabs, Accordion, Menu and Tooltip. The default theme composes those controls with documentation components such as code blocks, previews, property tables and API references. Reuse the default components when composing an official guide or view. Use the shared Web styles with the native Solid or React adapter to keep appearance consistent, including in Next.js.

The default Islands theme gives cards, callouts, code blocks, disclosures, file trees and reference tables rounded surfaces. Interactive previews use the same component styles as the article. Authored and native code blocks share a frame, caption and line-number layout. Property rows place the name and type above the description. Authored file lists and property tables retain their portable output.

## Show an interactive component preview [#live-preview]

To preview a counter, default-export the interactive component from `counter.solid.tsx` beside `guide/demo.mdx`. Add this reference to the page.

```mdx
<Example ref="./counter" />
```

Open the preview, use the counter and check that Code shows its source. For a React implementation add `counter.react.tsx` alongside it and configure the [framework preference](/site/authoring/#interactive-component-preview).

A component example opens in Preview. The Code view shows one source file at a time. A single file has a title on the right of the toolbar. Multi-file examples have a file selector there, and the adjacent copy button copies the selected file. Changing files leaves the live preview mounted.

## Choose between content and UI

For an article component with a browser view, register it with `defineComponent` and supply its Markdown projection. Put the browser entry behind an [island](/framework/rendering/#mount-a-small-island). Prefer a native renderer when an application already owns the UI and needs to compose its own [content primitives](/framework/content-primitives/).

Check the projected article after adding a component. Example code should remain readable in Markdown and a transcript should be reachable without playing media. The [projection guide](/sdk/content-model/#project-and-review-losses) explains how targets report loss.

## Show source and emphasize code lines

Use `src` to show code from a captured file next to the document or in one of its subdirectories. Add `region` to select the lines between named `#region` and `#endregion` comments. The same snippet appears in HTML and Markdown, and the publication records its source file and lines.

```mdx
<CodeBlock src="./_snippets/client.ts" region="connect" />
```

Add `highlight="2,4-6"` to emphasize lines, `focus="4-6"` to dim the rest, and `added="5"` or `removed="6"` to mark changes. Set `lineNumbers="true"` or `lineNumbers="false"` for the block. Line numbers start at the first line shown, including when a region is selected.

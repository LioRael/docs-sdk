import type { JSX } from "@solidjs/web"
import type { Labels } from "@docs-sdk-dev/web/labels"

/** Preserve the frame geometry before activation. Pass HTML from a trusted example renderer. */
export function ExamplePreviewFrame(props: {
  html: string
  labels: Pick<Labels, "examplePreview" | "exampleCode" | "props" | "exampleTrace">
  code?: boolean
  theme?: import("@docs-sdk-dev/core").ExamplePreview["theme"]
  controls?: boolean
  trace?: boolean
  resetIcon?: JSX.Element
  propsIcon?: JSX.Element
  traceIcon?: JSX.Element
}) {
  return (
    <div data-docs-example-prerender="" inert aria-hidden="true">
      {(props.code || props.controls || props.trace) && (
        <div class="playground-toolbar">
          {props.code && (
            <div class="playground-views">
              <span class="docs-frame-tab" data-selected="">
                {props.labels.examplePreview}
              </span>
              <span class="docs-frame-tab">{props.labels.exampleCode}</span>
            </div>
          )}
          {(props.controls || props.trace) && (
            <div class="playground-editor-actions">
              <div class="playground-panel-toggles">
                <span class="playground-tool">
                  {props.propsIcon}
                  {props.labels.props}
                </span>
                {props.trace && (
                  <span class="playground-tool">
                    {props.traceIcon}
                    {props.labels.exampleTrace}
                  </span>
                )}
              </div>
              <span class="playground-tool">{props.resetIcon}</span>
            </div>
          )}
        </div>
      )}
      <div class="example-body">
        <div
          data-docs-style-isolate={props.theme === "inherit" ? undefined : ""}
          style="display:contents"
          innerHTML={props.html}
        />
      </div>
    </div>
  )
}

import { createSignal } from "solid-js"
import { Reading } from "@docs-sdk-dev/solid/reading"
import "./_shared/demo.css"
import "./framework-reading-progress.css"

export default function ReadingProgressExample() {
  const [viewport, setViewport] = createSignal<HTMLElement>()
  const [article, setArticle] = createSignal<HTMLElement>()
  return (
    <div class="framework-demo">
      <Reading.Progress
        storageKey="framework-reading-progress-solid"
        label="Example reading progress"
        article={article()}
        viewport={viewport()}
      />
      <section
        aria-label="Example scroll area"
        tabindex={0}
        ref={setViewport}
        class="framework-scroll"
      >
        <article ref={setArticle}>
          <p data-reading-id="capture">
            Capture maps each authored file or adapter record to an identity, title, and input
            revision.
          </p>
          <p data-reading-id="compile">
            Compile runs templates and projections. The build reports malformed authoring inputs at
            their source location.
          </p>
          <p data-reading-id="publish">
            Publish writes a revision with document paths, anchors, and a semantic index. A Reader
            resolves the identity against the manifest.
          </p>
          <p data-reading-id="browser">
            The browser can then enhance selected controls, while the article remains readable on
            its own.
          </p>
        </article>
      </section>
    </div>
  )
}

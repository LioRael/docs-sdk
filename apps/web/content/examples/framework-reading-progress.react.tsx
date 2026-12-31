/** @jsxImportSource react */
"use client"

import { useRef } from "react"
import { Reading } from "@docs-sdk-dev/react/reading"
import "./_shared/demo.css"
import "./framework-reading-progress.css"

export default function ReadingProgressExample() {
  const viewport = useRef<HTMLElement>(null)
  const article = useRef<HTMLElement>(null)
  return (
    <div className="framework-demo">
      <Reading.Progress
        storageKey="framework-reading-progress-react"
        label="Example reading progress"
        article={article}
        viewport={viewport}
      />
      <section
        aria-label="Example scroll area"
        tabIndex={0}
        ref={viewport}
        className="framework-scroll"
      >
        <article ref={article}>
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

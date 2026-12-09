/** @jsxImportSource react */
"use client"

import "@docs-sdk-dev/react/image-zoom.css"
import { MediaZoom } from "@docs-sdk-dev/react/content/client"

export default function MediaZoomExample() {
  return (
    <MediaZoom.Image
      src="/docs-sdk-cover.png"
      alt="Docs SDK cover"
      width={360}
      height={189}
      loading="lazy"
    />
  )
}

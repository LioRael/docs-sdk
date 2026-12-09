import "@docs-sdk-dev/solid/image-zoom.css"
import { MediaZoom } from "@docs-sdk-dev/solid/content/interactive"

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

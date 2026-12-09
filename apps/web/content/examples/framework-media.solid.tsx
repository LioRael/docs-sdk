import { Media } from "@docs-sdk-dev/solid/content"
import "./framework-media.css"

export default function MediaExample() {
  return (
    <Media.Root class="framework-media">
      <Media.Image
        src="/docs-sdk-icon.png"
        alt="Docs SDK app icon"
        width={64}
        height={64}
        loading="lazy"
      />
      <Media.Caption>The Docs SDK app icon.</Media.Caption>
    </Media.Root>
  )
}

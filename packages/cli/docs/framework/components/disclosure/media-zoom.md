# Media Zoom

## Interactive preview

The labelled preview opens a larger view of the Docs SDK app icon.

## Usage and source code

```tsx
import { MediaZoom } from "@docs-sdk-dev/solid/content/interactive"

export function Zoom() {
  return (
    <MediaZoom.Root>
      <MediaZoom.Trigger>Enlarge app icon</MediaZoom.Trigger>
      <MediaZoom.Preview>
        <MediaZoom.Title>Docs SDK app icon</MediaZoom.Title>
        <img src="/favicon.ico" alt="Docs SDK app icon" />
        <MediaZoom.Close>Close</MediaZoom.Close>
      </MediaZoom.Preview>
    </MediaZoom.Root>
  )
}
```

## Anatomy

`Root` is a dialog. `Trigger` opens it, `Preview` renders the dialog content, `Title` names it, and `Close` dismisses it. `createMediaZoomBehavior` creates its dialog controller.

## State, styling and accessibility

Keep the title and close control in the preview. Escape dismisses the dialog and focus returns to its trigger. Constrain preview dimensions on small viewports. Zoom here changes the presentation of the media in a dialog.

## Rendering and projection

Keep the original image, caption or transcript available in the document body.

## API reference

[`@docs-sdk-dev/solid/content/interactive`](../../../reference/api/solid-content-interactive.md)

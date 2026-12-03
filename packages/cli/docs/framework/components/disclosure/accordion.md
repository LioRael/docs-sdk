# Accordion

## Interactive preview

Expand Capture and Publish independently to compare the two phases.

## Usage and source code

| Host     | Import                                |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/choices` |
| React 19 | `@docs-sdk-dev/react/content/client`  |

```tsx
import { Accordion } from "@docs-sdk-dev/solid/content/choices"

export function CaptureDetails() {
  return <Accordion.Root defaultValue={["capture"]} multiple>
    <Accordion.Item value="capture">
      <Accordion.Header><Accordion.Trigger>Capture</Accordion.Trigger></Accordion.Header>
      <Accordion.Panel>Read the source files and declared dependencies.</Accordion.Panel>
    </Accordion.Item>
  </Accordion.Root>
}
```

## Anatomy

`Root` owns open values. Each `Item` contains a `Header` with `Trigger`, followed by `Panel`. The UI SDK controller is exposed as `createAccordionBehavior`.

## State, styling and accessibility

Controlled open values are an array; set `multiple` to allow independent branches. Use stable values and a heading level that fits the document. When customizing the trigger with `render`, preserve the bindings that UI SDK supplies. Style expanded state via its state attributes.

## Rendering and projection

Authored accordions use native disclosures before enhancement. An enhanced article opens a panel when a reader follows a fragment into it. A native parts composition follows the UI SDK mounting and transition options you choose. Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module.

## API reference

[React interactive content declarations](../../../reference/api/react-content-client.md)

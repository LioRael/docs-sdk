# Primitives

Use a primitive when you need another layout around a documented interaction. The framework exports named parts with their element, state and accessibility contracts.

| Parts                                                   | Where to start                                          |
| ------------------------------------------------------- | ------------------------------------------------------- |
| Headings, notes, tables, steps, media and links         | [Content parts](primitives/content.md)         |
| Code, choices, controls and request forms               | [Interactive parts](primitives/interactive.md) |
| Document scope, sections, metadata, sources and outline | [Document parts](primitives/document.md)       |
| Navigation, search, reading, feedback and dimensions    | [Application parts](primitives/application.md) |

`Table.HeaderCell` accepts native element attributes. `ContentTabs.Trigger` registers its value in a root context and receives keyboard semantics and state attributes from UI SDK. `CodeBlock.Viewport` reads a host-owned code state from `CodeBlock.Root`.

## Choose a renderer

* **Solid**

  Install `@docs-sdk-dev/solid`, `solid-js` and `@solidjs/web` from the supported versions for your publication. Import from the domain entry, such as `@docs-sdk-dev/solid/content/choices`. Pass a signal to controlled properties by calling its accessor in JSX, and give browser observers an owner.

* **React**

  Import static content from `@docs-sdk-dev/react/content` and interactive parts from `@docs-sdk-dev/react/content/client` or the domain entry. Use a stable store where a component consumes subscriptions. React uses `className` and `tabIndex` for JSX element props.

* **Next.js**

  Compose server-safe static parts in Server Components. Put dynamic part objects, hooks and host handlers in a module beginning with `"use client"`. Send strings, IDs and other serializable values into that module, then bind the behavior there.

## Customize a part

For a part that exposes UI SDK's `render` prop, preserve the generated attributes, events and ref when changing its underlying element. For a part implemented as a native element or a Docs SDK function, use the declared element props or put a wrapper around it. Style UI SDK state attributes. Test the result by keyboard, with a visible focus indicator and a meaningful accessible name.

Keep author-readable content in the page's portable body so Markdown and non-browser consumers can read it. When replacing an authored renderer, retain canonical anchors and call `renderDefault()` for segments whose browser lifecycle the framework already owns.

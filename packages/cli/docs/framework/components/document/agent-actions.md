# Agent Actions

## Interactive preview

The document action resolves Code Block and denies an unlisted route.

## Usage and source code

| Host     | Import                       |
| -------- | ---------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/agent`  |
| React 19 | `@docs-sdk-dev/react/client` |

```ts
import { createDocumentNavigationActions } from "@docs-sdk-dev/solid/agent"

export const navigation = createDocumentNavigationActions(
  () => [{ href: "/framework/hosts/", label: "Choose a Web host", kind: "document" }],
  href => { location.href = href },
)
```

## Anatomy

`createDocsAgent` accepts a context getter and an action check. `createDocumentNavigationActions` exposes `list` and `open` over current authorized targets. `createPlaygroundActions` tracks mounted control registrations and evaluates permission per action.

## State, styling and accessibility

Filter targets against the current host scope and preserve access checks on every action. A missing or denied target yields an unavailable result. Retain normal user-operable controls; the agent reaches the same named UI parts and authorization policy.

## Rendering and projection

Create browser-side interfaces in a Next.js Client Component and validate permission against the current trusted host. Authoring and source-write operations use their own authorization boundary.

## API reference

[Agent Bridge](https://ui-sdk.dev/docs/agents). [Framework host boundaries](../../hosts.md).

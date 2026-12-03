---
dimensions: { locale: en }
route: "/framework/behaviors/"
description: "Compose the shared behaviors behind navigation, finding sections, code, reading and live documentation."
---

# Behaviors

A behavior defines the state and actions of an interface. Use the shared Web Foundation when you own the UI or write an adapter. In Solid use its signal-based binding where available. With React subscribe through the matching hook or `useSyncExternalStore`; in Next.js that subscription belongs in a Client Component.

| Task                                                                           | Entry points                                   |
| ------------------------------------------------------------------------------ | ---------------------------------------------- |
| Resolve an active placement, navigate to a heading and keep an outline current | [Navigation](/framework/behaviors/navigation/) |
| Query an abortable search backend, format results and highlight matching text  | [Search](/framework/behaviors/search/)         |
| Copy source, bind content choices, and read reference previews                 | [Content](/framework/behaviors/content/)       |
| Apply reading preferences, measure progress and accept feedback                | [Reading](/framework/behaviors/reading/)       |
| Edit example props, send a request and manage island lifetimes                 | [Resources](/framework/behaviors/resources/)   |

Compose state with the adapter that already owns it. For example, `Search.Root` uses UI SDK Command for focus and keyboard selection, while `createSearchStore` runs the query and guards its results against stale responses. The store has no dependency on a React or Solid runtime. Pass a ready snapshot on the first render and start browser observation from a committed owner or effect.

Tests should drive a real named control by keyboard and pointer, then assert the resulting state or external effect. For an abortable backend, use two controllable promises with reversed completion order and verify the first signal was aborted. For an observer or subscription, remove its component and check that updates stop after disposal.

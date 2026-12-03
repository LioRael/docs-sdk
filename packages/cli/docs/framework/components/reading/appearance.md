# Appearance

## Interactive preview

Choose System, Light or Dark and inspect the stored appearance preference.

## Usage and source code

| Host     | Import                           |
| -------- | -------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/appearance` |
| React 19 | `@docs-sdk-dev/react/client`     |

```tsx
import { ThemeSwitcher } from "@docs-sdk-dev/solid/appearance"

export function AppearanceOptions() {
  return <ThemeSwitcher label="Appearance" renderOption={value => value} />
}
```

## Anatomy

`ThemeSwitcher` accepts `label`, per-option `labels`, `renderOption`, `defaultAppearance`, and an optional shared `preference`. `createAppearance` comes from the Web Foundation.

## State, styling and accessibility

The three options are mutually exclusive. System follows the host's color-scheme styling; explicit light or dark writes an attribute on the configured root. Supply an existing preference when several controls share it and attach it to your chosen root once.

## Rendering and projection

Compose these React parts in a Client Component with `'use client'` when using Next.js. Keep server-owned data serializable at the boundary and create handlers and controllers in the client module. The boot script can read stored appearance before hydration. The preview shares the appearance preference but leaves this sample's root application to its host.

## API reference

[Appearance behavior](../../behaviors/reading.md#createappearance).

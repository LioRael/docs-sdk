# @docs-sdk-dev/web/banner

## Exports

Import from `@docs-sdk-dev/web/banner`. Inspect the installed entry’s TypeScript declarations for full signatures.

### bannerHideScript

An inline script, placed right after the banner, that hides a dismissed banner before the page paints so it never
flashes.

### bannerStorageKey

The localStorage key that records a dismissal of the banner with this ID.

### mountBanner

Show each banner's dismiss button and let readers dismiss it. The dismissal lasts until the banner's ID changes,
and focus moves to the page's main content.

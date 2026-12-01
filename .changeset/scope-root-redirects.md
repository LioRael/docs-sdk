---
"@docs-sdk-dev/core": patch
"@docs-sdk-dev/cli": patch
"@docs-sdk-dev/solid": patch
---

A section's own URL, such as `/components/`, now redirects to its first page in the default edition instead of returning 404. `scopeRootRedirects` in Core computes these redirects for other publishers. On the default theme, a page shorter than the screen no longer lets the sidebar cover the footer.

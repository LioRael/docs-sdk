---
"@docs-sdk-dev/site": minor
"@docs-sdk-dev/cli": patch
---

`docs dev` updates open pages in place instead of reloading them. After a rebuild, a page whose HTML did not change stays as it is. A page that did change is swapped in through the Site's soft navigation and keeps its scroll position, focus and open accordions and disclosures; changed stylesheets are swapped without a flash, and the search index is read again. A page that cannot be updated in place, such as one with a new client script or without soft navigation, still reloads.

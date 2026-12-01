---
"@docs-sdk-dev/core": minor
"@docs-sdk-dev/cli": minor
"@docs-sdk-dev/solid": minor
"@docs-sdk-dev/site": minor
---

A project component can render with React: set `framework: "react"` next to `web`. The site compiles that module, and the local modules it imports, with React's JSX runtime. It mounts the component as an island with `react-dom` from the project, passing the compiled children. React loads only on pages that use a React component. Component modules now also build from the captured project snapshot, as examples do.

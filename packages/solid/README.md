# Docs SDK Solid Adapter

`@docs-sdk-dev/solid` supplies the Solid 2 static site renderer and UI SDK example previews for the Docs SDK CLI. Install it alongside Core and CLI at the same version.

Import `componentReference` from `@docs-sdk-dev/solid/component-reference` to build pages from exported Solid components (functions or consts) with local props types. Extraction comes from `@docs-sdk-dev/typescript`; the preset adds the Solid example entity, installation text and page template. The props table gains a Default column when any prop has a `@default` tag, and marks `@deprecated` props. The sidebar and edition switcher come from Core `buildNavigation`. Set an entry's `example` to any project-relative module that exports a default component. The build bundles exactly the declared examples, each as its own chunk, and previews load only when opened. Supply `site/style.css` to override the default stylesheet.

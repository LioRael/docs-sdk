# Docs SDK Solid Adapter

`@docs-sdk-dev/solid` supplies the Solid 2 static site renderer and UI SDK example previews for the Docs SDK CLI. Install it alongside Core and CLI at the same version.

Import `componentReference` from `@docs-sdk-dev/solid/component-reference` to build pages from exported Solid component functions with local props interfaces. Register each runnable `site/*-example.tsx` as an entry's example source. The module should export a default component. Interactive previews load only when opened. Supply `site/style.css` to override the default stylesheet.

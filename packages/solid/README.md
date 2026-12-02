# Docs SDK Solid Adapter

`@docs-sdk-dev/solid` supplies the Solid 2 static site renderer and UI SDK example previews for the Docs SDK CLI. New complete sites install `@docs-sdk-dev/site`. Existing projects can continue to use this renderer with the CLI. To embed documents in another Solid app, install `@docs-sdk-dev/framework-solid`.

Import `componentReference` from `@docs-sdk-dev/solid/component-reference` to build pages from exported Solid components (functions or consts) with local props types. Extraction comes from `@docs-sdk-dev/typescript`; the preset adds the Solid example entity, installation text and page template. The props table gains a Default column when any prop has a `@default` tag, and marks `@deprecated` props. The text the preset writes inside sections (the installation, preview and source sentences, table headers, Yes/No) follows the entry's `locale`: English and French are built in, a regional locale uses its language, others use English, and `componentReference({ text: { fr: { required: "Obligatoire" } } })` replaces single strings. Section titles are named per entry with section overrides, like any template's. The sidebar and edition switcher come from Core `buildNavigation`. Set an entry's `example` to any project-relative module that exports a default component. The build bundles exactly the declared examples, each as its own chunk, and previews load only when opened. Add `site/style.css` for local overrides. To retain the previous full-replacement behavior, set `site.theme.cssMode` to `"replace"`.

On wider screens, a long default sidebar scrolls independently of the article and stays in view as you read. On phones, opening Menu shows a scrollable list up to half the viewport height. Both layouts support keyboard navigation with JavaScript disabled.

## Solid application SDK

Install `@docs-sdk-dev/solid` for the document runtime, `/composition`, `/theme`, and `/search-ui`. Use `solid-js` at the matching version. The visual entries use `@solidjs/web`, and the optional search control uses `@ui-sdk/solid`. The runtime does not load the site builder.

Site projects install `@docs-sdk-dev/site`, which supplies the build adapter and the component reference provider. Existing low-level `buildSite` and `searchFiles` imports from the Solid root are supported when Site is installed. New integrations should use the Site CLI for project builds. The same low-level functions are available explicitly at `@docs-sdk-dev/solid/legacy-site`. Projects using only the component reference preset can install `@docs-sdk-dev/typescript` alongside Solid.

The `@docs-sdk-dev/framework-solid` runtime, theme, composition, search and stylesheet entries forward to the corresponding Solid SDK entries. Keep these compatibility paths for the 0.3 release line and review their removal in a breaking release after consumer migration.

# @docs-sdk-dev/solid/component-reference

## Exports

Import from `@docs-sdk-dev/solid/component-reference`. Inspect the installed entry’s TypeScript declarations for full signatures.

### PresetText

### PropFact

`default` comes from a `@default` (or `@defaultValue`) JSDoc tag. `deprecated` is present when the prop has a
`@deprecated` tag and holds its message, which may be empty. Both are absent otherwise.

### componentReference

### englishPresetText

The text this preset writes inside sections, per locale. `{source}`, `{name}`, `{web}` and `{revision}` are filled in
as inline code. Section titles are not here: entries name them with section overrides, like any template.

### presetTextFor

The text for a locale: project overrides, then built-in text for the locale or its language, then English.

### propsTable

Props table projected from extracted facts. The facts, not this text, are the source of truth.

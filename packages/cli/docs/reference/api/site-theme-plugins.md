# Site theme plugin composition

## Exports

Import from `@docs-sdk-dev/site/theme-plugins`. Inspect the installed entry’s TypeScript declarations for full signatures.

### SiteThemePlugin

An opt-in Site theme layer with an optional list of required local plugin names.

### SiteThemePluginClient

Optional browser hooks in a convention-discovered plugin's sibling client entry.

### composeSiteTheme

Compose enabled layers in dependency order on top of the selected Site theme.

### defineThemePlugin

Declare a theme layer. The filename supplies the stable plugin name.

# Integrate an existing host or Reader

Decide which side owns the publication. A producer builds and exports it. A host reads it and owns its routes or application shell. Use the Framework rendering guide for Solid composition and the Reader guide for read-only access. A program reading Markdown or semantic data has no need for the Site renderer.

Read the installed package's exports before choosing an import. In particular, an older consumer may expose Reader through `@docs-sdk-dev/core/reader`. Use the Reader constructor and artifact-access contract provided by that release. Keep credentials and filesystem transport in the host.

For documentation shipped by a software dependency, identify the consuming workspace and its installed dependency version. Where supported, `docs context --package <name> --export <name> --from <consumer-dir>` selects a public documentation export. A successful lookup should identify the selected revision, route or section. Preserve missing, unsupported and ambiguous outcomes when an exact edition cannot be resolved.

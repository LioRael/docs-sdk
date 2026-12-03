# Connect, generate or extend

Start with the actual input. For existing Markdown files, check file discovery. An OpenAPI contract or TypeScript public entry can feed a reference adapter. For remote content, acquire a reproducible input using the producer's connection, then verify that changing an upstream record changes the right publication.

Use the installed source and generation guides for the record contract. A Source reads records. A Collection groups them and may generate documents directly. A View selects or orders existing records. A Template is useful for shared output structure. Keep IDs stable when titles change and preserve evidence for generated facts. A second input record is a better check of discovery than a single happy-path fixture.

For a local resource, use a typed default export in a matching file under `content/`. Keep the definition beside its feature or in a directory by type. The suffix chooses the resource, such as `.collection.ts`, `.template.ts`, or `.component.ts`. Keep a stable explicit ID if a resource will move and callers reference it by ID.

For an installed extension, read the package exports and SDK peer range, then import its descriptor or factory from one `.extension.ts` file. Check that the lockfile includes the package and that `docs build` publishes the expected route or semantic fact. Remove the activation file to disable it and rebuild to verify removal. The dependency can stay installed while you check that its contributions disappear. Programmatic hosts can pass the same descriptor through `extensions`.

If the package declares the extension in `docsSdkRegistry`, run `docs registry list --package <package>` and `docs registry preview <name> --package <package>`. Review the module, source, version, and target, then pass the hash to `docs registry apply <name> --package <package> --review <sha256>`. This writes the activation without executing it. Review again after an npm upgrade. A checked-out Registry can copy a reviewed source to an `.extension.ts` target using `--registry <file> --mode copy`.

To include a package-provided document in a local `.view.ts` file, use `include(doc("scope/id"))` with its documented identity. Combine it with local content in the view. A dependency error points to the activation file and names the required and active versions. Resolve the mismatch there and rebuild before reading the new output.

Exercise operations with their declared permissions. For interactive components, check the Web result and the portable projection, and keep the producer entry out of browser chunks.

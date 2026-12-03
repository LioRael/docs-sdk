# @docs-sdk-dev/openapi

## 0.3.0

### Minor Changes

- b294c68: Contribute all operations, schemas and fields from an OpenAPI catalogue, including schemas without an operation or reference page.

  When a site publishes only provider data, its root redirects to the manifest.

- 600e0e5: Publish the reachable model graph for an OpenAPI operation, including field and schema references, recursive types and source evidence for same-name file aliases.

### Patch Changes

- 854b4c3: Preserve fields and required constraints declared beside a schema reference in an OpenAPI 3.1 allOf member.
- a4b5f6f: Extract OpenAPI 3.1 boolean schemas in fields, array items and named models, including whole-file JSON and YAML references.
- 661168c: Preserve value types for dictionary schemas and show the underlying types of named fieldless models in request and response sections.
- 47e1f43: Decode percent-encoded JSON Pointer fragments consistently for OpenAPI references and retain their source provenance.
- 3dc038a: Retain external example addresses and their declaration files in operation facts, and show the addresses in API reference pages.
- f657158: Retain OpenAPI 3.1 models used in array prefixes and patterned properties, and show the declared array positions in API reference pages.
- 06f6496: Preserve array item types and inline fields in OpenAPI 3.1 type lists and respect the declared version when displaying nullable fields.
- edfd6cd: Resolve Path Item references across JSON and YAML files. Generate operations at their mounted API paths with evidence from the actual method declaration and reference sites.
- 7bfc2b6: Include declared response headers in operation facts and API reference pages, with examples and links to referenced models. Resolve reusable headers across JSON and YAML files with source evidence.
- be03575: Resolve standalone OpenAPI components from project files, including components used by split Path Items. Keep nested references relative to their declaration files and attach source evidence to generated operations.
- 1d2ddcb: Preserve inherited fields and requirement evidence through cross-file OpenAPI schema aliases.
- Updated dependencies [8a4c159]
- Updated dependencies [8fc3021]
- Updated dependencies [cd5cfcc]
- Updated dependencies [5a45639]
- Updated dependencies [44ae069]
- Updated dependencies [abe6130]
- Updated dependencies [548eb61]
- Updated dependencies [cbdfba7]
- Updated dependencies [0b6b73b]
- Updated dependencies [1643cf6]
- Updated dependencies [89d1499]
- Updated dependencies [06f69da]
- Updated dependencies [8f5256f]
- Updated dependencies [8c7c97b]
- Updated dependencies [2b9c2f0]
- Updated dependencies [118ddd6]
- Updated dependencies [caee211]
- Updated dependencies [82b4ab6]
- Updated dependencies [a466831]
- Updated dependencies [e965b1e]
- Updated dependencies [bcd834b]
- Updated dependencies [99e9c6b]
- Updated dependencies [34ae7ec]
- Updated dependencies [e432d18]
- Updated dependencies [2ae7ad2]
- Updated dependencies [e053846]
- Updated dependencies [b25af07]
- Updated dependencies [55dd7e3]
- Updated dependencies [6171a23]
- Updated dependencies [4b236fc]
- Updated dependencies [1331489]
- Updated dependencies [3359961]
- Updated dependencies [39891c6]
- Updated dependencies [a78d28a]
- Updated dependencies [e9be9ea]
- Updated dependencies [94fa010]
- Updated dependencies [37281db]
- Updated dependencies [96c5e76]
- Updated dependencies [70953b2]
- Updated dependencies [891099b]
- Updated dependencies [a3d88d9]
- Updated dependencies [37a85a4]
- Updated dependencies [3e6c114]
  - @docs-sdk-dev/core@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [672633a]
- Updated dependencies [5fff745]
- Updated dependencies [0b12cdf]
  - @docs-sdk-dev/core@0.2.0

## 0.1.0

### Patch Changes

- 421ae91: Allow browser hosts to extract multi-file OpenAPI specifications without Node filesystem or path APIs.
- d04e569: Resolve path and operation parameters by name and location. Operation overrides appear once in API reference output, and duplicate declarations in one list produce located diagnostics.
- 7ae9617: Extract media-typed parameters, render parameter examples and record referenced parameter schemas in operation facts.
- a65b1c1: Retain named schema references for composed and inline media types in OpenAPI entities, reference tables and section dependencies.
- a5f235d: Extract and project all declared request and response representations, including their examples and schema dependencies.
- 027cca4: Preserve required properties across allOf members and include their constraint locations in semantic field provenance.
- b0ce744: Preserve the upstream Git commit and path for OpenAPI operations, referenced components, schemas and fields when their source reader supplies Git provenance.
- Updated dependencies [dfe0535]
- Updated dependencies [b9dc223]
- Updated dependencies [ac981b1]
- Updated dependencies [5d81dc2]
- Updated dependencies [c8113f4]
- Updated dependencies [9eebce2]
- Updated dependencies [2ef8f36]
- Updated dependencies [7be89c8]
- Updated dependencies [3ea9382]
- Updated dependencies [c46cee0]
- Updated dependencies [78e3181]
- Updated dependencies [652ccfb]
- Updated dependencies [6b6e74b]
- Updated dependencies [6bae494]
- Updated dependencies [a231a18]
- Updated dependencies [97c9672]
- Updated dependencies [8e2516c]
- Updated dependencies [d3eabc5]
- Updated dependencies [4676033]
- Updated dependencies [ea6bdbb]
- Updated dependencies [73d0270]
- Updated dependencies [b338471]
- Updated dependencies [27aef02]
- Updated dependencies [0da35b3]
- Updated dependencies [58a859b]
- Updated dependencies [ca9ed9a]
- Updated dependencies [71ae6c5]
- Updated dependencies [c23a62b]
- Updated dependencies [123e693]
- Updated dependencies [5706c96]
- Updated dependencies [ca6cf6c]
- Updated dependencies [0a130b8]
- Updated dependencies [9310c61]
- Updated dependencies [7720706]
- Updated dependencies [d717d55]
- Updated dependencies [24e0789]
- Updated dependencies [ea359a7]
- Updated dependencies [db58dd9]
- Updated dependencies [38d0cd6]
- Updated dependencies [fb7c12b]
- Updated dependencies [6a9a005]
- Updated dependencies [18141fe]
- Updated dependencies [c03a26a]
- Updated dependencies [5273bce]
- Updated dependencies [79c42d9]
- Updated dependencies [7103a73]
- Updated dependencies [66aafa0]
- Updated dependencies [209ec84]
- Updated dependencies [f6c101e]
- Updated dependencies [ab601e0]
- Updated dependencies [5b432e9]
- Updated dependencies [aaed196]
- Updated dependencies [c07f223]
- Updated dependencies [f35ca59]
- Updated dependencies [e7240b9]
- Updated dependencies [0759d75]
- Updated dependencies [da8cc0a]
- Updated dependencies [d4d9626]
- Updated dependencies [1db7205]
- Updated dependencies [64f633c]
- Updated dependencies [44e797f]
- Updated dependencies [1223961]
- Updated dependencies [0aa706b]
- Updated dependencies [94cc560]
- Updated dependencies [07975c7]
- Updated dependencies [5a7e252]
- Updated dependencies [65c5458]
- Updated dependencies [78e3181]
- Updated dependencies [e90b8f5]
- Updated dependencies [4643467]
- Updated dependencies [a32128f]
- Updated dependencies [6313c63]
- Updated dependencies [935fd14]
- Updated dependencies [af1e42e]
- Updated dependencies [1c00b27]
- Updated dependencies [4a6fe63]
- Updated dependencies [e60ae37]
- Updated dependencies [aaff75a]
- Updated dependencies [a713974]
- Updated dependencies [8fbac4a]
- Updated dependencies [f57a2c1]
- Updated dependencies [97a8995]
  - @docs-sdk-dev/core@0.1.0

## 0.0.3

### Patch Changes

- Publish the Docs SDK packages from GitHub Actions using npm Trusted Publishing.
- Updated dependencies
  - @docs-sdk-dev/core@0.0.3

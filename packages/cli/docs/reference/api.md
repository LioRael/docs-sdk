# Public API

This reference describes the packages used to build this edition of the manual. For differences between releases, see [runtime and package compatibility](compatibility.md). Use the package that owns your task. Each page below is generated from a public TypeScript entry. It includes overloads, declared parameters and available JSDoc. The [public module index](api/module-index.md) lists every typed import path in the source distribution. Match an npm installation against its own `exports` and `types` entries.

### Read a member contract

The member block below an exported signature lists resolved SDK members. A path such as `Root().props.value` is the `value` field on the props passed to `Root`. A number in parentheses identifies an overload in declaration order. The type beside each member shows accepted values or return types. Optional means the caller may omit the argument or property. A default appears when it is explicitly declared in JSDoc. For runtime behavior, follow the component guide or the configuration defaults.

| Task                                                      | Entry                                                   |
| --------------------------------------------------------- | ------------------------------------------------------- |
| Configure the website, metadata and theme                 | [Site configuration](api/site-config.md)       |
| Declare a source, collection, template or document module | [Sources and authoring](api/core-authoring.md) |
| Share a reader's selection between controls               | [Context and bindings](api/core-context.md)    |
| Contribute reusable behavior                              | [Extensions](api/core-extensions.md)           |
| Read a publication in a browser, CLI or worker            | [Portable Reader](api/reader.md)               |
| Find the documentation for an installed npm package       | [Installed documentation](api/reader-node.md)  |
| Resolve documentation across several packages             | [Dependency resolution](api/linker.md)         |
| Present a document inside a Solid application             | [Solid runtime](api/solid.md)                  |
| Generate declarations or component pages                  | [TypeScript references](api/typescript.md)     |
| Generate operation and schema documentation               | [OpenAPI references](api/openapi.md)           |

For a working configuration, start with [reference generation](../framework/generation.md). For a host that reads published bytes, see [Read a pinned publication](../sdk/reader.md).

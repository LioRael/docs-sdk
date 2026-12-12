---
dimensions: { locale: en }
description: "Choose a public module and inspect declarations generated from the installed packages."
---

# Docs SDK Public TypeScript API

This reference describes the packages used to build this edition of the manual. For differences between releases, see [runtime and package compatibility](/reference/compatibility/). Use the package that owns your task. Each page below is generated from a public TypeScript entry. It includes overloads, declared parameters and available JSDoc. The [public module index](/reference/api/module-index/) lists every typed import path in the source distribution. Match an npm installation against its own `exports` and `types` entries.

### Read one section [#one-section]

Start with the first [pinned Reader example](/sdk/reader/). On the object returned by `openDocs`, call `docs.withContext({ locale: "en" }).read("get-started/installation", { section: "body" })`. Read `value.markdown` when `status` is `exact`. For overloads or parameter types go directly to the [openDocs declaration](/reference/api/reader/#opendocs).

On npm 0.8.1 check the [API differences](/reference/compatibility/#release-behavior) before using the compiler, source cache or SSR options shown in the source reference.

### Read a member contract

The member block below an exported signature lists resolved SDK members. A path such as `Root().props.value` is the `value` field on the props passed to `Root`. A number in parentheses identifies an overload in declaration order. The type beside each member shows accepted values or return types. Optional means the caller may omit the argument or property. A default appears when it is explicitly declared in JSDoc. For runtime behavior, follow the component guide or the configuration defaults.

| Task                                                      | Entry                                                   |
| --------------------------------------------------------- | ------------------------------------------------------- |
| Configure the website, metadata and theme                 | [Site configuration](/reference/api/site-config/)       |
| Declare a source, collection, template or document module | [Sources and authoring](/reference/api/core-authoring/) |
| Share a reader's selection between controls               | [Context and bindings](/reference/api/core-context/)    |
| Contribute reusable behavior                              | [Extensions](/reference/api/core-extensions/)           |
| Read a publication in a browser, CLI or worker            | [Portable Reader](/reference/api/reader/)               |
| Find the documentation for an installed npm package       | [Installed documentation](/reference/api/reader-node/)  |
| Resolve documentation across several packages             | [Dependency resolution](/reference/api/linker/)         |
| Present a document inside a Solid application             | [Solid runtime](/reference/api/solid/)                  |
| Generate declarations or component pages                  | [TypeScript references](/reference/api/typescript/)     |
| Generate operation and schema documentation               | [OpenAPI references](/reference/api/openapi/)           |

For a working configuration, start with [reference generation](/framework/generation/). For a host that reads published bytes, see [Read a pinned publication](/sdk/reader/).

For HTTP access to this website’s published documentation, see the [Docs SDK Documentation API](/developers/).

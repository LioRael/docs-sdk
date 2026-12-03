---
dimensions: { locale: en }
description: "Build and consume versioned documentation without depending on a website renderer."
---

# Docs SDK

Use this layer to build a content product or an offline knowledge base. Compile authoring inputs once, publish the outputs your consumers need, and open the selected revision through the Reader.

| Layer  | Responsibility                                                                 | First task                                      |
| ------ | ------------------------------------------------------------------------------ | ----------------------------------------------- |
| Core   | Compile content, references and source facts into document and semantic models | [Build structured content](/sdk/content-model/) |
| Reader | Resolve public document identities and editions from a publication             | [Read a pinned publication](/sdk/reader/)       |
| Linker | Resolve installed documentation dependencies and review changes between pins   | [Resolve installed documentation](/sdk/linker/) |
| Host   | Supply byte access, publishing, a renderer or request authorization            | [Integrate a Web host](/framework/hosts/)       |

## Follow a document through the system

1. The compiler gives a source page a stable [identity](/sdk/identity/) and resolves its parts with authoring context.
2. The publication gives the document an edition, route and one or more target artifacts. An artifact inventory describes the exact bytes.
3. A consumer opens that inventory at a retained revision. The Reader resolves the requested identity and context before retrieving its content.
4. When a package publishes a document interface, the consumer resolves the package's installed version and public export. The Linker records the resolved publication and related dependency pins.

A host can choose Markdown for an agent endpoint and IR or static HTML for the website. Use the same revision for each one when the result needs reproducible evidence.

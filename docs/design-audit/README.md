# Design requirements audit

Reviewed the Docs SDK Space project index and its 22 direct children. The catalog returned no continuation and no child had descendants. The numbers below identify the original documents; line ranges count lines in the canonical Markdown blocks joined in page order. Cross-references to later decisions preserve their scope. A historical benchmark is evidence for its recorded version and corpus. Workbench, new Fumadocs-specific work and physical-device acceptance are excluded at the project owner's request.

| ID | Space source | Requirements and evidence |
| --- | --- | --- |
| 00 | [Docs SDK](https://chatgpt.com/space/page_6b07035d9cbc8191b93247f70bf02c11) | [Audit record](index-and-receipts.md) |
| 01 | [Source、Context 与生成式资源实施进度](https://chatgpt.com/space/page_f81a1c2f54fc8191bfb4d520c80502ff) | [Audit record](index-and-receipts.md) |
| 02 | [Docs SDK — Context, Value Binding, Discovery & Generative Resources RFC (2026-12-02)](https://chatgpt.com/space/page_f8805d75a5848191af04507068061363) | [Audit record](source-context.md) |
| 03 | [Docs SDK 内容接入与多框架文档架构定稿](https://chatgpt.com/space/page_a4bd4b957304819182e7244c8309a32b) | [Audit record](source-context.md) |
| 04 | [Docs SDK 双 RFC 集成与迁移验收](https://chatgpt.com/space/page_25c28abbf1f88191b476b15e948da5c8) | [Audit record](index-and-receipts.md) |
| 05 | [Docs SDK — Experience Architecture & Public API Redesign RFC (2026-12-02)](https://chatgpt.com/space/page_cf53bf7017b88191958a992c5da01ebd) | [Audit record](experience.md) |
| 06 | [Docs SDK — Source System 2.0 & Blume Competitive DX RFC (2026-12-02)](https://chatgpt.com/space/page_ad0604882db08191b28b03ef26d9e113) | [Audit record](source-context.md) |
| 07 | [Docs SDK — Architecture Consolidation, Progressive DX & Template-optional Collections RFC (2026-12-02)](https://chatgpt.com/space/page_2be5389f48748191b290c0b50c78e99c) | [Audit record](experience.md) |
| 08 | [Docs SDK 混合渲染与可移植发布验收](https://chatgpt.com/space/page_66b309bd8810819188b9a4e751ce8483) | [Audit record](index-and-receipts.md) |
| 09 | [Docs SDK — Original Default Theme & Theme System 2.0 RFC (2026-11-28)](https://chatgpt.com/space/page_eebd23d7a0c4819180aee90b9f462d15) | [Audit record](experience.md) |
| 10 | [Docs SDK — Hybrid Content Rendering & Document UI System RFC (2026-12-02)](https://chatgpt.com/space/page_8f2bc59bffc881918da0ee401b046d0d) | [Audit record](experience.md) |
| 11 | [Pinned Reader 并发文本读取验证 · 2026-12-02](https://chatgpt.com/space/page_5631902103dc8191914356ec709c5ea5) | [Audit record](index-and-receipts.md) |
| 12 | [Reader 前缀检索性能验证 · 2026-12-02](https://chatgpt.com/space/page_a56b707d8138819191bf2908a7124a1e) | [Audit record](index-and-receipts.md) |
| 13 | [Next-generation Architecture, Documentation Dependencies & Competitive DX RFC](https://chatgpt.com/space/page_6b0eacf7ad6881918c0f4c6be9e8df9f) | [Audit record](architecture.md) |
| 14 | [Docs SDK — Content Foundation & Composable Capabilities v0.3](https://chatgpt.com/space/page_610949600ab4819180bc41a38943ff2b) | [Audit record](architecture.md) |
| 15 | [Product Architecture — SDK, Site & Framework](https://chatgpt.com/space/page_f178275c6ecc8191acc8f7983f567d74) | [Audit record](architecture.md) |
| 16 | [Docs SDK Product Vision and Architecture](https://chatgpt.com/space/page_bc124294f3fc8191b1e1046274236299) | [Audit record](architecture.md) |
| 17 | [Docs SDK — Architecture & DX Refactor RFC (2026-11-28)](https://chatgpt.com/space/page_2946e265e30c81919b696e674c16c985) | [Audit record](architecture.md) |
| 18 | [Docs SDK — Consolidated Engineering & Ecosystem Audit (2026-11-27)](https://chatgpt.com/space/page_1e213ba332d08191b1a52b40ed7914b1) | [Audit record](architecture.md) |
| 19 | [Example Runtime — Product Vision & Architecture](https://chatgpt.com/space/page_4629979924348191892e98047374c70c) | [Docs integration and the deferred independent product](index-and-receipts.md#example-runtime-decision-19) |
| 20 | [Document Runtime & Semantic Model v0.2](https://chatgpt.com/space/page_d3086a4afbf08191888b9a6e39633584) | [Audit record](runtime-template.md) |
| 21 | [Docs SDK Template System 设计](https://chatgpt.com/space/page_d3476ab536c48191abadc100ebd8b996) | [Audit record](runtime-template.md) |
| 22 | [Lenso Docs Feature Audit and Docs SDK Migration Strategy](https://chatgpt.com/space/page_a6b342fb0ce88191a0a818b4764e8e2b) | [Audit record](lenso.md) |

## Recheck after the example projection and Solid package changes

The December 3 recheck used `7436c628` (the merge of PR #520). All 23 Space pages were retrieved again, totaling 4,578 source lines. Comparing decoded lines with the previous source export found additional delivery records in 01 and the removal of one historical line in 19. The other 21 documents have identical source lines. Their existing clause coordinates above still apply.

- [Source, Context and architecture (02, 03, 06, 13–18)](source-architecture-recheck.md)
- [Experience, authoring, themes and hybrid rendering (05, 07, 09, 10)](experience.md#recheck-against-7436c628)
- [Runtime and Template (20, 21)](runtime-template.md), [Lenso migration (22)](lenso.md)
- [Index, dated records and the documentation example integration (00, 01, 04, 08, 11, 12, 19)](index-and-receipts.md)

The thousand-page runtime benchmark ran again on the integrated checkout at `cb9f4873`. Its cold compile took 65.60 ms, the shared template reorder 8.28 ms, and 1,000 exact section reads 0.59 ms. These are single-run timings for the synthetic corpus. The archived maintenance report was also replayed. The original trials did not establish a general 50% reduction in both time and tokens.

## Integrated verification

A clean detached checkout of `beebd6bd4cb64bd73799940767629c50b1469bad` passed the frozen install, TypeScript checks and static build. The complete Node suite passed 683/683 with no skips, and the complete Chromium suite passed 101/101 with one worker. Documentation contracts passed 612 checks with zero errors, warnings or waivers. Diagnostics passed. The retrieval dataset produced Recall@3 of 1.0, MRR of 0.8762 and 25/25 correct citations.

The tarball gate included the installed Lenso CLI extension, standalone CLI, published TypeScript declarations, a fresh starter, and a static-only HTTP deployment read by an independent pinned Reader. The two-document deployment loaded its two linked script/style assets and kept project source files inaccessible. The [component handbook](component-handbook.md) records the ten-step single-corpus scenario.

# 操作与本地 MCP 工具

在安装了 CLI 的项目中运行 `docs operations`，可查看输入和输出 schema。将操作 ID 传给 `docs op`，或直接在 MCP 客户端使用工具名。

默认模式提供 Context 和 Check。`--advanced` 启用只读高级模式，`--advanced --allow read,write` 额外开放写入工具。服务器可进一步限制项目代码执行。启用的扩展也可以在高级模式中添加操作。

| 操作 | MCP 工具 | 本地模式 | 写入内容 |
| --- | --- | --- | --- |
| `docs.explain` | `docs_explain` | 高级 | 无 |
| `docs.project-types` | `docs_project-types` | 高级 | 无 |
| `extension.skills` | `extension_skills` | 高级 | 无 |
| `content.refactor.preview` | `content_refactor_preview` | 高级 | 无 |
| `content.refactor.apply` | `content_refactor_apply` | 有写权限的高级模式 | `sources`, `host-state` |
| `content.refactor.revert` | `content_refactor_revert` | 有写权限的高级模式 | `sources`, `host-state` |
| `content.new.preview` | `content_new_preview` | 高级 | 无 |
| `content.fix.preview` | `content_fix_preview` | 高级 | 无 |
| `content.new.apply` | `content_new_apply` | 有写权限的高级模式 | `sources`, `host-state` |
| `content.fix.apply` | `content_fix_apply` | 有写权限的高级模式 | `sources`, `host-state` |
| `resources.plan` | `resources_plan` | 高级 | 无 |
| `resources.variants` | `resources_variants` | 高级 | 无 |
| `resources.coverage` | `resources_coverage` | 高级 | 无 |
| `resources.materialize` | `resources_materialize` | 高级 | 无 |
| `resources.validate` | `resources_validate` | 高级 | 无 |
| `docs.context.validate` | `docs_context_validate` | 高级 | 无 |
| `docs.context.available-values` | `docs_context_available-values` | 高级 | 无 |
| `content.scaffold.preview` | `content_scaffold_preview` | 高级 | 无 |
| `content.scaffold.apply` | `content_scaffold_apply` | 有写权限的高级模式 | `sources`, `host-state` |
| `registry.source.preview` | `registry_source_preview` | 高级 | 无 |
| `registry.source.apply` | `registry_source_apply` | 有写权限的高级模式 | `sources`, `host-state` |
| `registry.list` | `registry_list` | 高级 | 无 |
| `registry.preview` | `registry_preview` | 高级 | 无 |
| `registry.apply` | `registry_apply` | 有写权限的高级模式 | `sources`, `host-state` |
| `template.registry.list` | `template_registry_list` | 高级 | 无 |
| `template.registry.preview` | `template_registry_preview` | 高级 | 无 |
| `template.registry.apply` | `template_registry_apply` | 有写权限的高级模式 | `sources`, `host-state` |
| `sources.inspect` | `sources_inspect` | 高级 | 无 |
| `sources.sync` | `sources_sync` | 有写权限的高级模式 | `sources`, `host-state` |
| `sources.restore` | `sources_restore` | 有写权限的高级模式 | `host-state` |
| `block.inspect` | `block_inspect` | 高级 | 无 |
| `block.read` | `block_read` | 高级 | 无 |
| `block.preview` | `block_preview` | 高级 | 无 |
| `block.apply` | `block_apply` | 有写权限的高级模式 | `sources` |
| `content.replace` | `content_replace` | 有写权限的高级模式 | `sources` |
| `content.upgrade.preview` | `content_upgrade_preview` | 高级 | 无 |
| `content.upgrade.apply` | `content_upgrade_apply` | 有写权限的高级模式 | `sources` |
| `fragment.preview` | `fragment_preview` | 高级 | 无 |
| `fragment.apply` | `fragment_apply` | 有写权限的高级模式 | `sources` |
| `navigation.preview` | `navigation_preview` | 高级 | 无 |
| `navigation.apply` | `navigation_apply` | 有写权限的高级模式 | `sources` |
| `content.mdx.inspect` | `content_mdx_inspect` | 高级 | 无 |
| `content.mdx.preview` | `content_mdx_preview` | 高级 | 无 |
| `content.mdx.apply` | `content_mdx_apply` | 有写权限的高级模式 | `sources` |
| `module.publish` | `module_publish` | 有写权限的高级模式 | `output`, `host-state` |
| `docs.build` | `docs_build` | 有写权限的高级模式 | `output`, `host-state` |
| `docs.deploy.prepare` | `docs_deploy_prepare` | 有写权限的高级模式 | `output` |
| `docs.deploy.verify` | `docs_deploy_verify` | 高级 | 无 |
| `docs.prepare-web` | `docs_prepare-web` | 有写权限的高级模式 | `host-state` |
| `docs.build.isolated` | `docs_build_isolated` | 有写权限的高级模式 | `host-state` |
| `docs.diff` | `docs_diff` | 高级 | 无 |
| `docs.diff.page` | `docs_diff_page` | 高级 | 无 |
| `docs.history` | `docs_history` | 高级 | 无 |
| `docs.rollback` | `docs_rollback` | 有写权限的高级模式 | `output`, `host-state` |
| `docs.verify` | `docs_verify` | 高级 | 无 |
| `docs.audit` | `docs_audit` | 高级 | 无 |
| `docs.doctor` | `docs_doctor` | 高级 | 无 |
| `docs.diagnostics` | `docs_diagnostics` | 高级 | 无 |
| `docs.validate` | `docs_validate` | 高级 | 无 |
| `template.inspect` | `template_inspect` | 高级 | 无 |
| `template.inspect.page` | `template_inspect_page` | 高级 | 无 |
| `template.plan` | `template_plan` | 有写权限的高级模式 | `host-state` |
| `template.preview` | `template_preview` | 高级 | 无 |
| `template.artifacts` | `template_artifacts` | 高级 | 无 |
| `template.inputs` | `template_inputs` | 高级 | 无 |
| `template.read` | `template_read` | 高级 | 无 |
| `template.apply` | `template_apply` | 有写权限的高级模式 | `sources` |
| `docs.read` | `docs_read` | 高级 | 无 |
| `docs.projection.catalog` | `docs_projection_catalog` | 高级 | 无 |
| `docs.projections` | `docs_projections` | 高级 | 无 |
| `docs.read.chunk` | `docs_read_chunk` | 高级 | 无 |
| `semantic.entities` | `semantic_entities` | 高级 | 无 |
| `semantic.entity` | `semantic_entity` | 高级 | 无 |
| `semantic.relations` | `semantic_relations` | 高级 | 无 |
| `semantic.trace` | `semantic_trace` | 高级 | 无 |
| `docs.context` | `docs_context` | 默认 | 无 |
| `docs.search` | `docs_search` | 高级 | 无 |
| `docs.eval` | `docs_eval` | 高级 | 无 |
| `docs.migrate` | `docs_migrate` | 高级 | 无 |
| `docs.migrate.page` | `docs_migrate_page` | 高级 | 无 |
| `docs.migrate.file` | `docs_migrate_file` | 高级 | 无 |
| `docs.migrate.apply` | `docs_migrate_apply` | 有写权限的高级模式 | `sources`, `host-state` |
| `docs.review` | `docs_review` | 高级 | 无 |
| `docs.impact` | `docs_impact` | 高级 | 无 |
| `docs.impact.page` | `docs_impact_page` | 高级 | 无 |
| `contracts.check` | `contracts_check` | 默认 | 无 |
| `contracts.check.page` | `contracts_check_page` | 高级 | 无 |
| `docs.derivations` | `docs_derivations` | 高级 | 无 |
| `docs.derivations.page` | `docs_derivations_page` | 高级 | 无 |
| `docs.derivations.plan` | `docs_derivations_plan` | 高级 | 无 |
| `docs.derivations.migrate` | `docs_derivations_migrate` | 高级 | 无 |
| `docs.derivations.confirm` | `docs_derivations_confirm` | 有写权限的高级模式 | `sources`, `host-state` |

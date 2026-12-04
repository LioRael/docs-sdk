# Operations and local MCP tools

Run `docs operations` in the installed project to read the input and output schemas. Pass the operation ID to `docs op`, or use the tool name in an MCP client.

The default profile exposes Context and Check. The advanced profile is read-only with `--advanced` and grants write tools with `--advanced --allow read,write`. A server can further restrict project-code execution. Enabled extensions can add extra operations to the advanced profile.

| Operation | MCP tool | Local profile | Writes |
| --- | --- | --- | --- |
| `docs.explain` | `docs_explain` | Advanced | None |
| `docs.project-types` | `docs_project-types` | Advanced | None |
| `extension.skills` | `extension_skills` | Advanced | None |
| `content.refactor.preview` | `content_refactor_preview` | Advanced | None |
| `content.refactor.apply` | `content_refactor_apply` | Advanced with write permission | `sources`, `host-state` |
| `content.refactor.revert` | `content_refactor_revert` | Advanced with write permission | `sources`, `host-state` |
| `content.new.preview` | `content_new_preview` | Advanced | None |
| `content.fix.preview` | `content_fix_preview` | Advanced | None |
| `content.new.apply` | `content_new_apply` | Advanced with write permission | `sources`, `host-state` |
| `content.fix.apply` | `content_fix_apply` | Advanced with write permission | `sources`, `host-state` |
| `resources.plan` | `resources_plan` | Advanced | None |
| `resources.variants` | `resources_variants` | Advanced | None |
| `resources.coverage` | `resources_coverage` | Advanced | None |
| `resources.materialize` | `resources_materialize` | Advanced | None |
| `resources.validate` | `resources_validate` | Advanced | None |
| `docs.context.validate` | `docs_context_validate` | Advanced | None |
| `docs.context.available-values` | `docs_context_available-values` | Advanced | None |
| `content.scaffold.preview` | `content_scaffold_preview` | Advanced | None |
| `content.scaffold.apply` | `content_scaffold_apply` | Advanced with write permission | `sources`, `host-state` |
| `registry.source.preview` | `registry_source_preview` | Advanced | None |
| `registry.source.apply` | `registry_source_apply` | Advanced with write permission | `sources`, `host-state` |
| `registry.list` | `registry_list` | Advanced | None |
| `registry.preview` | `registry_preview` | Advanced | None |
| `registry.apply` | `registry_apply` | Advanced with write permission | `sources`, `host-state` |
| `template.registry.list` | `template_registry_list` | Advanced | None |
| `template.registry.preview` | `template_registry_preview` | Advanced | None |
| `template.registry.apply` | `template_registry_apply` | Advanced with write permission | `sources`, `host-state` |
| `sources.inspect` | `sources_inspect` | Advanced | None |
| `sources.sync` | `sources_sync` | Advanced with write permission | `sources`, `host-state` |
| `sources.restore` | `sources_restore` | Advanced with write permission | `host-state` |
| `block.inspect` | `block_inspect` | Advanced | None |
| `block.read` | `block_read` | Advanced | None |
| `block.preview` | `block_preview` | Advanced | None |
| `block.apply` | `block_apply` | Advanced with write permission | `sources` |
| `content.replace` | `content_replace` | Advanced with write permission | `sources` |
| `content.upgrade.preview` | `content_upgrade_preview` | Advanced | None |
| `content.upgrade.apply` | `content_upgrade_apply` | Advanced with write permission | `sources` |
| `fragment.preview` | `fragment_preview` | Advanced | None |
| `fragment.apply` | `fragment_apply` | Advanced with write permission | `sources` |
| `navigation.preview` | `navigation_preview` | Advanced | None |
| `navigation.apply` | `navigation_apply` | Advanced with write permission | `sources` |
| `content.mdx.inspect` | `content_mdx_inspect` | Advanced | None |
| `content.mdx.preview` | `content_mdx_preview` | Advanced | None |
| `content.mdx.apply` | `content_mdx_apply` | Advanced with write permission | `sources` |
| `module.publish` | `module_publish` | Advanced with write permission | `output`, `host-state` |
| `docs.build` | `docs_build` | Advanced with write permission | `output`, `host-state` |
| `docs.deploy.prepare` | `docs_deploy_prepare` | Advanced with write permission | `output` |
| `docs.deploy.verify` | `docs_deploy_verify` | Advanced | None |
| `docs.prepare-web` | `docs_prepare-web` | Advanced with write permission | `host-state` |
| `docs.build.isolated` | `docs_build_isolated` | Advanced with write permission | `host-state` |
| `docs.diff` | `docs_diff` | Advanced | None |
| `docs.diff.page` | `docs_diff_page` | Advanced | None |
| `docs.history` | `docs_history` | Advanced | None |
| `docs.rollback` | `docs_rollback` | Advanced with write permission | `output`, `host-state` |
| `docs.verify` | `docs_verify` | Advanced | None |
| `docs.audit` | `docs_audit` | Advanced | None |
| `docs.doctor` | `docs_doctor` | Advanced | None |
| `docs.diagnostics` | `docs_diagnostics` | Advanced | None |
| `docs.validate` | `docs_validate` | Advanced | None |
| `template.inspect` | `template_inspect` | Advanced | None |
| `template.inspect.page` | `template_inspect_page` | Advanced | None |
| `template.plan` | `template_plan` | Advanced with write permission | `host-state` |
| `template.preview` | `template_preview` | Advanced | None |
| `template.artifacts` | `template_artifacts` | Advanced | None |
| `template.inputs` | `template_inputs` | Advanced | None |
| `template.read` | `template_read` | Advanced | None |
| `template.apply` | `template_apply` | Advanced with write permission | `sources` |
| `docs.read` | `docs_read` | Advanced | None |
| `docs.projection.catalog` | `docs_projection_catalog` | Advanced | None |
| `docs.projections` | `docs_projections` | Advanced | None |
| `docs.read.chunk` | `docs_read_chunk` | Advanced | None |
| `semantic.entities` | `semantic_entities` | Advanced | None |
| `semantic.entity` | `semantic_entity` | Advanced | None |
| `semantic.relations` | `semantic_relations` | Advanced | None |
| `semantic.trace` | `semantic_trace` | Advanced | None |
| `docs.context` | `docs_context` | Default | None |
| `docs.search` | `docs_search` | Advanced | None |
| `docs.eval` | `docs_eval` | Advanced | None |
| `docs.migrate` | `docs_migrate` | Advanced | None |
| `docs.migrate.page` | `docs_migrate_page` | Advanced | None |
| `docs.migrate.file` | `docs_migrate_file` | Advanced | None |
| `docs.migrate.apply` | `docs_migrate_apply` | Advanced with write permission | `sources`, `host-state` |
| `docs.review` | `docs_review` | Advanced | None |
| `docs.impact` | `docs_impact` | Advanced | None |
| `docs.impact.page` | `docs_impact_page` | Advanced | None |
| `contracts.check` | `contracts_check` | Default | None |
| `contracts.check.page` | `contracts_check_page` | Advanced | None |
| `docs.derivations` | `docs_derivations` | Advanced | None |
| `docs.derivations.page` | `docs_derivations_page` | Advanced | None |
| `docs.derivations.plan` | `docs_derivations_plan` | Advanced | None |
| `docs.derivations.migrate` | `docs_derivations_migrate` | Advanced | None |
| `docs.derivations.confirm` | `docs_derivations_confirm` | Advanced with write permission | `sources`, `host-state` |

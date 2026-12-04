---
description: "复核软件事实的变化，根据证据分派文档修复，并验证下一份发布版本。"
---

# 复核文档变更

保留基准版本的发布目录和可信的产物清单摘要。用两者复核当前项目。

```sh
docs review --against /path/to/base/site --baseline-pin "$inventory_digest" --json
docs review --against /path/to/base/site --baseline-pin "$inventory_digest" --format markdown
```

JSON 报告包含当前源快照、语义影响、契约发现和维护任务。任务会指向受影响的文档版本与章节或依赖原因、应保留的路由，或者附带源证据的契约发现。生成的参考章节应追溯到负责它的来源。影响或契约报告指出变化后，检查相关的手写内容、示例、译文和引用。

后续检查应把报告中的源快照版本作为前置条件。若 SDK 支持对应的结构化操作，先查看预览、完成复核，再执行写入。手写内容的修复应让维护者复核差异。按需运行示例检查，再用同一个基准重新复核。经过授权的构建会发布下一版本。在交付宿主中验证该版本，并保留其清单摘要供下次使用。收到阅读反馈时，按所报告的版本复现并把证据带入下一次复核。

## 复核依赖来源的版本 [#review-editions-that-follow-a-source]

来源指南或扩展事实发生变化时，用 `docs derivations --source <document> --status stale --json` 查找过期版本。将受影响的版本与基准发布物比较，并查看该版本还依赖哪些其他来源。编辑负责的内容并验证，再[确认已复核的计划](/zh-CN/site/editions/)。提交版本改动及更新后的确认记录。

## 配置 CI 质量门禁 [#configure-a-ci-quality-gate]

`--gate report` 用于生成建议报告。`--gate errors` 在出现契约错误时失败。`--gate strict` 还会阻止契约警告、删除公开路由及影响分析仅能给出保守结果的变更。门禁失败时仍会生成报告，并返回非零状态。无效或不匹配的基准会在复核前失败。

GitHub Actions 可使用仓库中的 `.github/actions/docs-impact` 组合操作构建 PR 的基准提交并执行 `docs review`。在 `review` 输入中提供项目命令，在 `gate` 输入中选择策略。只有产物读者有权限查看完整报告及其源证据时，才启用 `upload-review`。

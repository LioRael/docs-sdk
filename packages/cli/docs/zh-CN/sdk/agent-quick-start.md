# SDK Agent 快速入门

选择读取或生成文档发布物。两项任务都从自己的程序运行。

如果要让 Agent 读取已安装依赖的安装章节，请选择 **SDK（读取）**，并提供包的文档导出或发布物清单版本，以及要读取的文档和章节。

## 你想构建什么？

在程序中读取固定版本的产物，只使用 Reader。

## 复制任务

```text
从真实文档发布物中读取一个章节。

1. 在新目录运行 npm init -y。 使用现有锁文件对应的包管理器。下列命令以 npm 为例。 先运行 npm view @docs-sdk-dev/reader version 确认可用版本，再运行 npm install @docs-sdk-dev/reader。所需版本尚未发布时，安装对应的 Reader tarball。
2. 运行 npx skills@latest add LioRael/docs-sdk --skill docs-sdk。在当前会话打开安装后的 docs-sdk/SKILL.md，遵循对应版本的任务参考。
3. 在项目或负责文档的工作区包中创建或更新 AGENTS.md，保留现有规则。原位更新同名区块，若无则追加一次：
   <!-- docs-sdk:start -->
   遵循 docs-sdk Skill，阅读已安装版本的手册和公开类型。保留语义标识与来源，验证产物和错误处理。
   <!-- docs-sdk:end -->
4. 使用 openDocs 打开固定版本的目录，或通过 @docs-sdk-dev/reader/node 的 openPackageDocs 读取包的命名文档导出。从消费包所在目录解析，核对目录的独立版本，再读取对应上下文和章节。参考 https://docs-sdk.dev/zh-CN/sdk/reader/。
5. 针对真实发布物运行程序，检查解析到的正文和版本，再请求一个不存在的章节并处理其状态。运行项目检查。
```

## 手动搭建

按[读取固定版本的发布物](reader.md)或[发布文档](publication.md)操作。

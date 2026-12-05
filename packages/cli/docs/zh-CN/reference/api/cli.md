# @docs-sdk-dev/cli

## 导出 [#exports]

从 `@docs-sdk-dev/cli` 导入。完整签名见已安装入口的 TypeScript 声明。

### Command

`docs` 命令各自是一个操作请求的简写。CLI 通过 `parseCommand` 解析。命令帮助和站点 CLI 参考都从该表生成。所有操作也可通过 `docs op <id> '<input-json>'` 运行。

### DevMessage

### DevServer

`docs dev` 构建并提供站点，项目文件变化时重新构建并更新打开的页面。重建使用与 `docs build` 相同的流程，所见即所发布；内容编辑复用已缓存的 Web 构建，只需重新编译和写入。构建完成后，HTML 未变化的页面保持原样；有变化的页面由 Site 的软导航原地替换，保留滚动位置、焦点和已展开的内容，无法原地替换时重新加载。构建失败时继续提供最近一次成功的站点，并在每个打开的页面上显示错误及其文件和行号，直到重建成功。

### Host

### PublicationSource

供读取操作替代项目 `dist/site` 使用的已发布站点，例如部署后的静态站点。每次读取都按所打开发布物的产物清单核验。

### RemoteMcpOptions

### RemoteSite

### RemoteSiteOptions

通过 HTTP(S) 读取已部署的 Docs SDK 静态站点。`artifacts.json` 记录各文件的大小及 SHA-256。它自身的 SHA-256 标识当前发布物。只下载调用需要的文件，按清单校验，并以摘要缓存已验证字节。

### SourceHostOptions

### agentGuide

与当前安装版本匹配的 Agent 指南，根据操作注册表生成。`packages/cli/llms.txt` 中的副本通过测试保持一致。

### audit

每项改变状态的操作追加一行。日志记录请求的操作及其结果，不写入操作输入。

### buildProjectSite

### cliReference

根据已安装 CLI 的命令和操作注册表生成命令目录。

### commands

### createMcpServer

### createRemoteMcpServer

面向已部署静态站点的只读 MCP 服务器。通过 HTTP(S) 读取站点的发布清单、搜索索引、Markdown 和语义分片，并按产物清单验证各文件。无需本地项目、构建或项目代码。使用 `pin` 时，只接受指定的当前发布物。

### execute

### openRemoteSite

### operations

### parseCommand

The operation request a command spells, or null when the command does not name an operation.

### protocolVersions

按从新到旧排列。客户端请求其中一个时返回该版本，其余请求使用最新版本。

### remoteSiteUrl

将站点 URL 规范化为实际提供文件的目录。

### serveDev

### serveMcp

通过 stdio 提供服务，直至客户端关闭 stdin。stdout 只输出协议消息。

### serveRemoteMcp

通过 stdio 将已部署的静态站点作为只读 MCP 服务器提供。先打开站点，因此站点不可达、URL 没有发布物或固定摘要不匹配时，会在客户端连接前失败。日志写入 stderr。

### toolName

### utilityCommands

用于说明或提供操作的命令，本身不属于操作。

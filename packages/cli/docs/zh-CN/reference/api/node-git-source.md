# @docs-sdk-dev/node/git-source

## 导出 [#exports]

从 `@docs-sdk-dev/node/git-source` 导入。完整签名见已安装入口的 TypeScript 声明。

### GitSourceLock

### openGitSource

离线打开已恢复的挂载。所有来源均为只读，并按调用方锁定记录验证。

### pinGitSource

对可信本地克隆解析一次引用。锁定记录不含本地路径，可以在克隆之间使用。

### readGitHistory

读取不可变的第一父提交历史。浅克隆无法证明请求的历史完整。

### restoreGitSource

将确切提交恢复到按内容寻址的缓存，保留上游检出及锁定记录。

### withFetchedGitSource

将一个引用或锁定的提交取到临时裸仓库，不检出上游文件。

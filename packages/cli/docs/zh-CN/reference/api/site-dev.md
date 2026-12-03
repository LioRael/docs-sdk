# @docs-sdk-dev/site/dev

## 导出 [#exports]

从 `@docs-sdk-dev/site/dev` 导入。完整签名见已安装入口的 TypeScript 声明。

### DevEvent

### DevMessage

### DevServer

`docs dev` 构建并提供站点，项目文件变化时重建并刷新打开的页面。重建使用与 `docs build` 相同的流程，内容编辑复用已缓存的 Web 构建，只需重新编译及写入。失败后继续提供最近一次成功站点，错误和源文件行号会显示在每个打开的页面，直到重建成功。

### serveDev

### servePreview

提供当前导出的文件，无需加载项目代码或触发构建。

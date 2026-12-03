# @docs-sdk-dev/site/dev

## 导出 [#exports]

从 `@docs-sdk-dev/site/dev` 导入。完整签名见已安装入口的 TypeScript 声明。

### DevEvent

### DevMessage

### DevServer

`docs dev` 构建并提供站点，项目文件变化时重新构建并更新打开的页面。重建使用与 `docs build` 相同的流程，所见即所发布；内容编辑复用已缓存的 Web 构建，只需重新编译和写入。构建完成后，HTML 未变化的页面保持原样；有变化的页面由 Site 的软导航原地替换，保留滚动位置、焦点和已展开的内容，无法原地替换时重新加载。构建失败时继续提供最近一次成功的站点，并在每个打开的页面上显示错误及其文件和行号，直到重建成功。

### serveDev

### servePreview

提供当前导出的文件，无需加载项目代码或触发构建。

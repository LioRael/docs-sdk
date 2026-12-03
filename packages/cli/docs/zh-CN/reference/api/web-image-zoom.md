# @docs-sdk-dev/web/image-zoom

## 导出 [#exports]

从 `@docs-sdk-dev/web/image-zoom` 导入。完整签名见已安装入口的 TypeScript 声明。

### ImageZoomLabels

把主题标记了 `data-docs-image-zoom` 的每张正文图片变成控件，在模态对话框中打开图片。带链接的图片保留其链接。按 Escape、点击关闭按钮或点击任意位置会关闭对话框，并把焦点还给图片。没有 JavaScript 时图片保持不变。

### mountImageZoom

为文档中每张已标记的图片启用放大，包括本次调用之前未见过的图片。多次调用共用同一个对话框；所有调用方的 signal 都中止后，对话框会被移除，图片也会恢复原状。

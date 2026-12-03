# @docs-sdk-dev/react/banner

## 导出 [#exports]

从 `@docs-sdk-dev/react/banner` 导入。完整签名见已安装入口的 TypeScript 声明。

### BannerOptions

### BannerText

所有语言共用的文本，或按地区及语言分别提供文本，例如 `{ en: "New", fr: "Nouveau" }`。

### bannerStorageKey

用于记录指定 ID 横幅已关闭的 localStorage 键。

### bannerTheme

显示在页眉上方的全站公告，标记和样式表与 Site 插件相同：`defineTheme({ extends: bannerTheme({ id: "v2", message: "Version 2 is out." }) })`。已关闭的横幅会保持隐藏且不会闪现，直到 ID 变化。

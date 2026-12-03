# @docs-sdk-dev/solid/banner

## 导出 [#exports]

从 `@docs-sdk-dev/solid/banner` 导入。完整签名见已安装入口的 TypeScript 声明。

### BannerOptions

### BannerText

所有语言共用的文本，或按地区及语言分别提供文本，例如 `{ en: "New", fr: "Nouveau" }`。

### bannerStorageKey

用于记录指定 ID 横幅已关闭的 localStorage 键。

### bannerTheme

位于顶栏上方的全站公告。可用 `defineTheme({ extends: bannerTheme({ id: "v2", message: "Version 2 is out." }) })` 合入主题。同一语言的页面渲染相同标记，保留软导航。

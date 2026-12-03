# Appearance

## 交互预览

Choose System, Light or Dark and inspect the stored appearance preference.

## 用法和源码

| 宿主       | 导入路径                             |
| -------- | -------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/appearance` |
| React 19 | `@docs-sdk-dev/react/client`     |

```tsx
import { ThemeSwitcher } from "@docs-sdk-dev/solid/appearance"

export function AppearanceOptions() {
  return <ThemeSwitcher label="Appearance" renderOption={value => value} />
}
```

## 部件结构

`ThemeSwitcher` 接受 `label`、逐项 `labels`、`renderOption`、`defaultAppearance`，以及可选的共享 `preference`。`createAppearance` 由 Web Foundation 提供。

## 状态、样式和可访问性

三个选项互斥。跟随系统时采用宿主的配色方案样式。显式选择浅色或深色时，会在指定根节点上写入属性。多个控件共享偏好时，传入已有偏好，并只在所选根节点上挂载一次。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 启动脚本可以在水合前读取已有外观偏好。预览共享外观偏好，是否将其应用到示例根节点由宿主决定。

## API 参考

[外观行为](../../behaviors/reading.md#createappearance)。

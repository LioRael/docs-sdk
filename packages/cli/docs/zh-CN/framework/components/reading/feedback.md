# Feedback

## 交互预览

Helpful writes to the browser. Reject writes to display error and then retry.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/feedback`       |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { createFeedbackBehavior, Feedback } from "@docs-sdk-dev/solid/feedback"

export function Helpful(props: { send(value: string): Promise<void> }) {
  const feedback = createFeedbackBehavior({
    allowed: value => value === "yes",
    submit: value => props.send(value),
  })
  return <Feedback.Root label="Was this guide helpful?" behavior={feedback}>
    <Feedback.Trigger value="yes">Helpful</Feedback.Trigger>
    <Feedback.Status>{status => status === "sent" ? "Feedback sent" : status}</Feedback.Status>
  </Feedback.Root>
}
```

预览会把获准的值写入当前浏览器的存储。打开 **Reject writes** 可以走失败流程，关闭后可重试。

## 部件结构

`Root` 为带标签的分组提供一个行为。`Trigger` 接受一个值。`Status` 接受用于渲染 `idle`、`pending`、`sent` 和 `error` 的函数。

## 状态、样式和可访问性

值被拒绝、已有提交进行中或宿主拒绝写入时，`send(value)` 返回 `false`。提交中禁用各按钮。为实时状态区域提供有用文案，出错后保持重试操作可见。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 由接收方宿主配置提交和权限。渲染后的文档和 Markdown 可以独立于传输使用。

## API 参考

[React 反馈 API 声明](../../../reference/api/react-feedback.md)。[反馈行为](../../behaviors/reading.md#createfeedbackbehavior)。

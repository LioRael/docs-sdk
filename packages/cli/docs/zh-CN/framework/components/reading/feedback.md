# Feedback

## 交互预览

Helpful writes to the browser. Reject writes to display error and then retry.

## 用法和源码

```tsx
import { createFeedbackBehavior, Feedback } from "@docs-sdk-dev/solid/feedback"

export function Helpful(props: { send(value: string): Promise<void> }) {
  const feedback = createFeedbackBehavior({
    allowed: (value) => value === "yes",
    submit: (value) => props.send(value),
  })
  return (
    <Feedback.Root label="Was this guide helpful?" behavior={feedback}>
      <Feedback.Trigger value="yes">Helpful</Feedback.Trigger>
      <Feedback.Status>
        {(status) => (status === "sent" ? "Feedback sent" : status)}
      </Feedback.Status>
    </Feedback.Root>
  )
}
```

点击 **Helpful**，观察提交状态。打开 **Reject writes** 可模拟写入失败，关闭后再次提交。生产环境应由接收端验证用户权限和文档标识，预览仅写入浏览器存储。

## 部件结构

`Root` 为带标签的分组提供一个行为。`Trigger` 接受一个值。`Status` 接受用于渲染 `idle`、`pending`、`sent` 和 `error` 的函数。

## 状态、样式和可访问性

值被拒绝、已有提交进行中或宿主拒绝写入时，`send(value)` 返回 `false`。提交中禁用各按钮。为实时状态区域提供有用文案，出错后保持重试操作可见。

## 渲染与投影

由接收方宿主配置提交和权限。渲染后的文档和 Markdown 可以独立于传输使用。

## API 参考

[`@docs-sdk-dev/solid/feedback`](../../../reference/api/solid-feedback.md)

[反馈行为](../../behaviors/reading.md#createfeedbackbehavior)。

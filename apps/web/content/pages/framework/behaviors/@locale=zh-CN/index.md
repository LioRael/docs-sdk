---
translatedFrom: "96b2cab8625f304ab59182845d5fc180bdd057eb79d1bc9c4e25b5165acf7fee"
description: "组合支撑导航、搜索、阅读、代码和实时文档的共享行为。"
route: "/framework/behaviors/"
---

# 交互行为

行为定义一套界面的状态和操作。应用自己管理界面或需要编写适配器时，可使用共享的 Web Foundation。Solid 优先使用已有的 signal 绑定。React 使用对应的 Hook 或 `useSyncExternalStore` 订阅，Next.js 中应把订阅放在客户端组件里。

| 任务                                           | 入口                                           |
| ---------------------------------------------- | ---------------------------------------------- |
| 解析当前导航位置、跳转到标题并保持目录同步     | [导航](/zh-CN/framework/behaviors/navigation/) |
| 查询可取消的搜索后端，格式化结果和高亮匹配文字 | [搜索](/zh-CN/framework/behaviors/search/)     |
| 复制源文本、绑定内容选项、读取引用预览         | [内容](/zh-CN/framework/behaviors/content/)    |
| 应用阅读偏好、测量进度并接收反馈               | [阅读](/zh-CN/framework/behaviors/reading/)    |
| 修改示例属性、发送请求并管理岛组件生命周期     | [资源](/zh-CN/framework/behaviors/resources/)  |

让已经拥有状态的适配器负责组合。例如，`Search.Root` 由 UI SDK Command 管理焦点和键盘选择，而 `createSearchStore` 负责查询及阻止陈旧响应覆盖结果。该 store 无需 React 或 Solid 运行时。首次渲染传入已就绪的快照，再在已提交的组件作用域或 effect 中开始浏览器观察。

测试时用键盘和指针操作带名称的真实控件，检查结果状态或外部效果。验证可取消的后端时，用两个可控制的 Promise，令后一个先完成，再验证第一个请求的信号已取消。对于观察器或订阅，移除所属组件后检查更新是否停止。

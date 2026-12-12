---
description: "用 Example 创建组件实时预览，展示源码，让 Markdown 读者也能看懂用法。"
---

# 使用内容组件

如果文章需要分步说明、可对比的示例或媒体文字稿，可以编写 MDX 页面。组件语法描述的内容可以投影到 HTML、Markdown 和搜索索引中。支持的字面量属性和子元素结构见[内容语法参考](/zh-CN/reference/syntax/)。

```mdx
<Steps>
  <Step>
    ### Build the site

    Run `docs build` in the documentation project.

  </Step>
  <Step>
    ### Inspect the publication

    Open `manifest.json` in the output directory.

  </Step>
</Steps>
```

| 读者要做的事         | 内容组件                    | 编写建议                                           |
| -------------------- | --------------------------- | -------------------------------------------------- |
| 按步骤完成操作       | `Steps` 和 `Step`           | 每一步都应有一个可以核实的结果。                   |
| 在执行操作前看到警告 | `Callout`                   | 将处理办法放在警告旁边。                           |
| 对比代码片段         | `CodeGroup`                 | 为每个围栏代码块设置唯一的标签。                   |
| 按框架选择说明       | `Tabs` 和 `Tab`             | 要在相关页面间保留选择时，绑定已声明的阅读偏好。   |
| 安装已发布的软件     | `PackageInstall`            | 使用字面量包名或版本号。                           |
| 浏览相关页面         | `Cards` 和 `Card`           | 用链接文字明确说明目标页面的内容。                 |
| 展开补充细节         | `Accordions` 和 `Accordion` | 把前置条件放在正文中容易找到的位置。               |
| 查看目录结构         | `Files`、`Folder` 和 `File` | 只列出完成任务所需的文件。                         |
| 阅读带日期的变更     | `Changelog` 和 `Release`    | 按实际发布版本归组，并说明变更的影响。             |
| 查阅带类型的字段     | `TypeTable`                 | 使用字面量字段定义，并在适当处链接完整契约。       |
| 跟随音频或视频       | `Audio` 或 `Video`          | 除媒体地址外，也要提供文字稿地址。                 |
| 查看单个片段或改动   | `CodeBlock` 或 `Diff`       | 标明实际使用的语言，并保留应用改动所需的完整输入。 |
| 说明公式或流程       | `Math` 或 `Mermaid`         | 让表达式或图表源代码在可移植输出中仍可理解。       |
| 运行编写好的示例     | `Playground`                | 引用已注册的示例，并提供说明或源码投影。           |
| 说明 API 操作        | `APIReference`              | 引用已发布的 OpenAPI 实体。                        |
| 解析已声明的值       | `Value`                     | 根据声明的上下文或数据契约绑定值。                 |
| 引用或内嵌其他资源   | `Reference` 或 `Include`    | 使用稳定标识，确认解析后的内容对同一批读者可用。   |

## 默认组件体系

Button、Select、Tabs、Accordion、Menu 和 Tooltip 等通用控件由 UI SDK 提供。默认主题将这些控件组成代码块、组件预览、属性表和 API 参考等文档组件。编写官方指南或视图时优先复用默认组件。Solid 和 React 使用各自的原生适配，Next.js 使用 React 适配，共用 Web 样式。

默认的 Islands 主题为卡片、提示框、代码块、折叠区域、文件树和参考表格使用圆角。交互预览与正文共用组件样式。正文代码块和原生代码块共用容器、标题栏和行号布局。属性表把名称和类型放在说明上方。文件列表和属性表仍可导出为可移植文档。

## 创建组件实时预览 [#live-preview]

例如，给计数器做一个实时预览。在 `guide/demo.mdx` 旁边新建 `counter.solid.tsx`，默认导出可交互的组件。把下面的引用放入页面。

```mdx
<Example ref="./counter" />
```

打开预览，操作计数器并核对代码视图。要展示 React 实现，在同一目录添加 `counter.react.tsx`，按[多框架预览](/zh-CN/site/authoring/#interactive-component-preview)配置框架偏好。

组件示例默认展示预览。代码视图每次展示一个源文件。单文件示例在工具栏右侧显示文件名，多文件示例在同一位置提供文件选择器。相邻的复制按钮复制当前文件。切换文件时，交互预览保持挂载。

## 选择内容组件或界面组件

如果文章组件需要浏览器视图，用 `defineComponent` 注册它，并提供 Markdown 投影。把浏览器入口放入[岛组件](/zh-CN/framework/rendering/#mount-a-small-island)。如果应用已经负责界面并需要组合自己的[内容原语](/zh-CN/framework/content-primitives/)，可以使用原生渲染器。

添加组件后检查文章的投影。代码示例在 Markdown 中应保持可读，读者无需播放媒体也能打开文字稿。有关各输出目标如何报告内容损失，见[投影指南](/zh-CN/sdk/content-model/#project-and-review-losses)。

## 引用源码与标记代码行

用 `src` 显示与文档同目录或位于其子目录中的已捕获代码。添加 `region` 可以选取具名 `#region` 和 `#endregion` 注释之间的行。HTML 与 Markdown 会展示同一段代码，发布物会记录文件及行号。

```mdx
<CodeBlock src="./_snippets/client.ts" region="connect" />
```

用 `highlight="2,4-6"` 强调指定行，用 `focus="4-6"` 淡化其余行。用 `added="5"` 或 `removed="6"` 标记变更，并用 `lineNumbers="true"` 或 `lineNumbers="false"` 控制整段的行号。选用代码区域时，行号仍从展示的第一行开始。

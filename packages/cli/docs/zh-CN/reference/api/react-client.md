# @docs-sdk-dev/react/client

## 导出 [#exports]

从 `@docs-sdk-dev/react/client` 导入。完整签名见已安装入口的 TypeScript 声明。

### Accordion

### ApiRequestWidget

### BoundDimensionPicker

### CodeBlock

### CodeGroup

### CodeSource

### ContentTabs

### ContextDimensionPicker

### ContextSurface

### ContextSurfaceProps

### CopyButton

### CopyCode

### Dimension

### DimensionPicker

### DimensionSelect

### DimensionSelectParts

### DocsProvider

### Document

### DocumentDimensionPicker

### DocumentTarget

### Feedback

### InteractiveNavigationTree

### InteractiveNavigationTreeProps

### IslandResource

### NavigationTreeParts

### Outline

### OutlineLink

### PersistenceProvider

```typescript
export declare function PersistenceProvider({ adapters, migrations, onError, children, }: PersistenceRegistration & {
    children: ReactNode;
}): import("react").FunctionComponentElement<import("react").ProviderProps<PersistenceRegistration | undefined>>;
```

### Playground

### PublishedDocument

### Reading

### ReferencePreview

### RegisteredIslands

将宿主生成的注册表附到当前文档所属区域。

### ScrollSpy

### Search

### SearchBehaviorOptions

### SearchDialog

### SearchDialogProps

### SearchSnapshot

### SectionSearch

### SectionSearchProps

### ThemeSwitcher

### VariantPlayground

### activateContentIsland

允许从宿主控件显式激活手动岛组件，也支持在分别打包的宿主模块间请求。

### createAccordionBehavior

Opens and closes items from outside the accordion: an "Expand all" button,
a link to a question on the page or a test. Pass it as the `controller` option.

### createChoiceBehavior

### createCodeBlockBehavior

### createComponentIslandLoader

### createContextBridge

### createDimensionBehavior

### createDocsAgent

独立宿主提供读取上下文和它明确授权的操作。

### createDocumentNavigationActions

每次操作都根据宿主当前已授权视图解析，包括软导航之后。

### createFeedbackBehavior

### createIslandLoader

### createPlaygroundActions

在已挂载且打开的视图中公开声明的联机示例属性。执行操作时仍由宿主授权。

### createReadingPreferences

### createSearchStore

### defineIslandAdapter

### observeReadingProgress

相对于宿主的滚动区域测量文档。订阅由传入的生命周期管理。

### readingAction

对文档阅读界面的访问权限。宿主发送请求或编辑源文件的回调需要独立策略。

### useBoundContext

### useContextValue

### useCurrentDocument

### useDimensionBehavior

### useDocsRuntime

### useDocsSearch

### useDocument

### useIslandContext

### useIslands

### useNavigationTreeModel

### useOutline

### useReadingProgress

### useRuntimeSearchBehavior

### useSearchBehavior

### visibleTreeRows

在 `expanded` 中的分支都打开时，按顺序返回可见树数据行，用于虚拟列表等扁平渲染。每行用 `TreeItem` 渲染并传入 `value`，树从数据读取层级、位置和子项。

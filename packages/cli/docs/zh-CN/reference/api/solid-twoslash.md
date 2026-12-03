# @docs-sdk-dev/solid/twoslash

## 导出 [#exports]

从 `@docs-sdk-dev/solid/twoslash` 导入。完整签名见已安装入口的 TypeScript 声明。

### TwoslashOptions

### twoslashTheme

主题插件，在围栏标有 `twoslash` 的代码块中显示 TypeScript 类型。读者把指针移到标识符上即可看到类型，查询的类型和代码块声明的错误显示在所在行下方。类型由 Twoslash 在构建时生成，页面不附带编译器。代码块出现未声明的错误时构建失败。需要在本包旁安装 `@docs-sdk-dev/typescript`。

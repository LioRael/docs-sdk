# @docs-sdk-dev/cli/store

## 导出 [#exports]

从 `@docs-sdk-dev/cli/store` 导入。完整签名见已安装入口的 TypeScript 声明。

### createFileContentStore

由可信应用管理的目录。写入者使用排他锁协作，读取者看到原子更新的指针。

### recoverFileContentRelease

在已有父目录下的新可写 store 中恢复所选的不可变发布版本。

# OpenAPI 参考

## 导出 [#exports]

从 `@docs-sdk-dev/openapi` 导入。完整签名见已安装入口的 TypeScript 声明。

### ApiOperation

### ApiSpec

### ApiText

### CodeSampleLanguage

API 参考页的请求示例，根据操作的服务端、路径、必填查询和请求头参数、认证及正文示例生成。只生成内容，不访问网络或执行代码。

### DeclaredCodeSample

规范通过 `x-codeSamples` 声明的示例，按原文保留。

### Example

具名的示例载荷。`name` 是 `examples` 中的键。单个 `example` 字段使用 `example`。

### ExternalExample

载荷 URI，以及用于解析相对 URI 的项目相对文档。

### Field

`source` 和 `revision` 指明声明字段的文件。通过 `allOf` 继承的字段可能来自另一个文件。

### LineRange

### MediaType

### Parameter

### RequestPanel

### RequestPanelCredential

读者可输入的凭据，例如 Bearer 令牌、Basic 用户名与密码，或请求头、查询参数中的 API 密钥。

### RequestPanelParameter

读者可以填写的参数。浏览器 `fetch` 无法设置 Cookie 参数，因此不会纳入。

### RequestPanelText

面板显示的集合 API 文案。`{server}` 替换成服务器 URL。

### Response

### ResponseHeader

### Schema

`source` 和 `revision` 指明声明 schema 的文件，可能是规范引用的其他文件。

### SecurityScheme

操作需要的安全方案。`label` 提供面向读者的说明，例如 “HTTP bearer” 或 “请求头 `X-Key` 中的 API 密钥”。

### apiEntities

为参考页面构建单个操作的事实及其可达模型。

### apiReference

按文档顺序为各操作生成参考页。页面 ID 为 kebab-case 的 operationId，标题取操作摘要。条目携带 API、schema 和字段实体，供页面、搜索与契约共用。

```typescript
/**
 * One reference page per operation, in document order. Page IDs are the kebab-case operationId; titles are the
 * operation summary. Entries carry the api, schema and field entities, so pages, search and contracts share them.
 */
export declare function apiReference(options: {
    id: string;
    scope: string;
    spec: string;
    source?: string;
    templateConfig?: string;
    context?: Context;
    /**
     * Only the operations with any of these tags. Declaring one collection per tag, each with its own scope, gives each
     * tag its own navigation group. Every tag listed must match an operation.
     */
    tags?: readonly string[];
    /** With `tags`, also the operations that have no tags, so a group such as "Other" can hold them. */
    untagged?: boolean;
    /** The scope of entity IDs (api:, schema:, field:), when collections of one spec share them; defaults to `scope`. */
    entityScope?: string;
    /** Replacements for the text API pages write, by locale or language, such as `{ fr: { required: "Obligatoire" } }`. */
    text?: Record<string, Partial<ApiText>>;
    /**
     * The languages of generated request samples, when an operation has an absolute server URL; `false` writes none.
     * Samples a spec declares with `x-codeSamples` are always shown. Defaults to cURL, JavaScript and Python.
     */
    codeSamples?: readonly CodeSampleLanguage[] | false;
    /**
     * A web-only "Try it" panel on pages whose operation has an absolute http(s) server: readers fill in parameters,
     * credentials and the body, and send the request from their browser. `false` turns it off. Defaults to on.
     */
    tryIt?: boolean;
}, read: ReadSource): import("@docs-sdk-dev/core").Collection<Page>;
```

### apiReferencePreset

将 OpenAPI 来源和推荐页面模板安装为一个可选扩展。

### apiTemplate

默认 OpenAPI 章节，可与自定义来源或 `extendTemplate` 配合使用。

### apiTextFor

按语言查找文本，依次采用项目覆盖、地区或语言的内置文本、英文。

### canTryOperation

判断面板能否调用操作。需要所有变量已解析的绝对 HTTP(S) 服务端地址。

### codeSampleLanguages

### englishApiText

API 页在章节内呈现的各语言文案。章节标题由集合模板配置（如 `sections.parameters.title`）指定，与其他模板一致。

### extractOpenApi

读取 JSON 形式的 OpenAPI 3 文档。来源以 `.yaml` 或 `.yml` 结尾时读取 YAML。操作保留文档顺序。Schema 引用解析为名称，可用同文件中的 `#/components/schemas/<Name>`、其他项目文件中的对应指针（如 `schemas.yaml#/components/schemas/<Name>`），或由单个 schema 构成的独立文件（如 `schemas/Pet.yaml`，按文件名命名）。路径相对于写入引用的文件，每个 schema 会记录其来源。参数、响应和请求正文也可使用当前或其他文件中的 `#/components/{parameters,responses,requestBodies,headers}/<Name>`，或者引用独立组件文件。同名但不同的 schema 及其他不受支持的引用会产生报告。

```typescript
/**
 * Read an OpenAPI 3 document in JSON, or in YAML when the source ends in `.yaml` or `.yml`. Operations keep document
 * order. Schema references resolve to schema names: `#/components/schemas/<Name>` in the same file, the same pointer in
 * another project file (`schemas.yaml#/components/schemas/<Name>`), or a whole file that is one schema
 * (`schemas/Pet.yaml`, named after the file). Paths are relative to the file holding the reference, and each schema
 * records the file it came from. Parameters, responses and request bodies may likewise refer to
 * `#/components/{parameters,responses,requestBodies,headers}/<Name>`, here or in another file, or to standalone component files. Two different schemas with one
 * name, and other references, are reported rather than guessed.
 */
export declare function extractOpenApi(read: ReadSource, source: string): Promise<ApiSpec>;
```

### extractor

### openApiEntities

提取后的规范中的所有操作、schema 和字段，包括没有操作使用的模型。

```typescript
/** All operations, schemas and fields in an extracted specification, including models with no operation consumers. */
export declare function openApiEntities(spec: ApiSpec, options: EntityScope): EntityInput[];
```

### openapi

为兼容的模板从被捕获的规范中发现 API 条目。

### requestPanel

面板属性。操作没有浏览器可调用的服务端时返回 `undefined`。

### requestPanelWidget

API 参考页中 Web 专用的试运行面板属性，根据操作事实生成。Web 宿主按 widget 名称挂载面板，从读者浏览器发送请求。面板属性只保留在 Web 投影里，不作为实体数据。

### schemasOf

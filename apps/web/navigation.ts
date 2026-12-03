import { defineNavigation, nav, type NavigationDefinition } from "@docs-sdk-dev/core"

const pages = (...ids: string[]) => ids.map((id) => nav.document(id))
const section = (
  id: string,
  title: Parameters<typeof nav.group>[0],
  groups: readonly NavigationDefinition[],
) => nav.group(title, groups, { id, role: "section" })
const componentGroup = (title: Parameters<typeof nav.group>[0], scope: string, ...ids: string[]) =>
  nav.group(title, pages(...ids.map((id) => "framework/components/" + scope + "/" + id)))

export const products = defineNavigation([
  nav.group(
    "Docs Site",
    [
      section("overview", { en: "Overview", "zh-CN": "概览" }, [
        nav.group(
          { en: "Get started", "zh-CN": "快速入门" },
          pages(
            "get-started/introduction",
            "get-started/quick-start",
            "get-started/installation",
            "get-started/choosing-an-approach",
          ),
        ),
        nav.group(
          { en: "Project essentials", "zh-CN": "项目基础" },
          pages("get-started/project-structure", "get-started/concepts", "site/development"),
        ),
        nav.group({ en: "Agents", "zh-CN": "Agent 指南" }, pages("site/agent-quick-start")),
      ]),
      section("authoring", { en: "Authoring", "zh-CN": "编写文档" }, [
        nav.group(
          { en: "Write content", "zh-CN": "撰写内容" },
          pages("site/authoring", "site/content-components", "reference/syntax"),
        ),
        nav.group(
          { en: "Organize content", "zh-CN": "组织内容" },
          pages("site/navigation", "site/editions", "site/composition"),
        ),
      ]),
      section("configuration", { en: "Configuration", "zh-CN": "配置" }, [
        nav.group(
          { en: "Site experience", "zh-CN": "站点体验" },
          pages("site/appearance", "site/search"),
        ),
        nav.group(
          { en: "Delivery", "zh-CN": "交付" },
          pages("site/access", "site/metadata", "site/deploy"),
        ),
        nav.group({ en: "Reference", "zh-CN": "参考" }, [
          ...pages("reference/configuration", "reference/cli", "reference/cli/operations"),
          nav.group({ en: "CLI commands", "zh-CN": "CLI 命令" }, [nav.collection("reference/cli")]),
        ]),
      ]),
      section("guides", { en: "Guides", "zh-CN": "指南" }, [
        nav.group({ en: "Publish a site", "zh-CN": "发布站点" }, pages("site/deployment-guides")),
        nav.group(
          { en: "Migrate and maintain", "zh-CN": "迁移和维护" },
          pages("reference/migration", "reference/diagnostics"),
        ),
        nav.group({ en: "Release support", "zh-CN": "版本支持" }, pages("reference/compatibility")),
      ]),
    ],
    {
      id: "site",
      role: "product",
      description: {
        en: "Author and publish a documentation site.",
        "zh-CN": "编写并发布文档站点。",
      },
    },
  ),
  nav.group(
    "Docs Framework",
    [
      section("overview", { en: "Overview", "zh-CN": "概览" }, [
        nav.group(
          { en: "Choose a host", "zh-CN": "选择宿主" },
          pages("framework/overview", "framework/hosts"),
        ),
        nav.group(
          { en: "Render a document", "zh-CN": "渲染文档" },
          pages("framework/rendering", "framework/reading"),
        ),
        nav.group({ en: "Agents", "zh-CN": "Agent 指南" }, pages("framework/agent-quick-start")),
      ]),
      section("components", { en: "Components", "zh-CN": "组件" }, [
        nav.group({ en: "Get started", "zh-CN": "快速入门" }, [
          nav.document("framework/components/index"),
          nav.document("views/component-catalog", {
            title: { en: "Component catalog", "zh-CN": "组件目录" },
          }),
        ]),
        componentGroup(
          { en: "Content", "zh-CN": "内容" },
          "content",
          "callout",
          "heading",
          "cards",
          "steps",
          "table",
          "type-table",
          "media",
          "file-list",
        ),
        componentGroup(
          { en: "Code", "zh-CN": "代码" },
          "code",
          "code-block",
          "code-group",
          "package-install",
          "copy",
        ),
        componentGroup(
          { en: "Disclosure", "zh-CN": "展开与折叠" },
          "disclosure",
          "tabs",
          "accordion",
          "file-tree",
          "media-zoom",
        ),
        componentGroup(
          { en: "References", "zh-CN": "参考资料" },
          "references",
          "reference-link",
          "reference-preview",
          "api-reference",
          "api-request",
        ),
        componentGroup(
          { en: "Navigation", "zh-CN": "导航" },
          "navigation",
          "navigation-tree",
          "outline",
          "dimension-picker",
          "document-navigation",
        ),
        componentGroup(
          { en: "Reading", "zh-CN": "阅读" },
          "reading",
          "reading-progress",
          "reading-mode",
          "reading-preferences",
          "feedback",
          "appearance",
        ),
        componentGroup(
          { en: "Examples", "zh-CN": "示例" },
          "examples",
          "playground",
          "variant-playground",
          "resource-preview",
          "sandbox-preview",
        ),
        componentGroup(
          { en: "Document experience", "zh-CN": "文档阅读体验" },
          "document",
          "document",
          "document-content",
          "search",
          "agent-actions",
        ),
      ]),
      section("primitives", { en: "Primitives", "zh-CN": "基础组件" }, [
        nav.group(
          { en: "Get started", "zh-CN": "快速入门" },
          pages("framework/primitives/index", "framework/content-primitives"),
        ),
        nav.group(
          { en: "Structure a document", "zh-CN": "组织文档结构" },
          pages("framework/primitives/document", "framework/primitives/content"),
        ),
        nav.group(
          { en: "Build an interactive reader", "zh-CN": "构建交互式阅读器" },
          pages("framework/primitives/interactive", "framework/primitives/application"),
        ),
      ]),
      section("behaviors", { en: "Behaviors", "zh-CN": "交互行为" }, [
        nav.group({ en: "Get started", "zh-CN": "快速入门" }, pages("framework/behaviors/index")),
        nav.group(
          { en: "Find a document", "zh-CN": "查找文档" },
          pages("framework/behaviors/navigation", "framework/behaviors/search"),
        ),
        nav.group(
          { en: "Read and interact", "zh-CN": "阅读与交互" },
          pages(
            "framework/behaviors/content",
            "framework/behaviors/reading",
            "framework/behaviors/resources",
          ),
        ),
      ]),
      section("guides", { en: "Guides", "zh-CN": "指南" }, [
        nav.group(
          { en: "Connect content", "zh-CN": "连接内容" },
          pages("framework/sources", "framework/generation"),
        ),
        nav.group(
          { en: "Build reference documentation", "zh-CN": "构建参考文档" },
          pages("framework/api-reference-example"),
        ),
        nav.group(
          { en: "Customize", "zh-CN": "自定义" },
          pages("framework/custom-layout", "framework/extensions"),
        ),
      ]),
    ],
    {
      id: "framework",
      role: "product",
      description: {
        en: "Build a document experience in your application.",
        "zh-CN": "在应用中构建文档阅读体验。",
      },
    },
  ),
  nav.group(
    "Docs SDK",
    [
      section("overview", { en: "Overview", "zh-CN": "概览" }, [
        nav.group(
          { en: "Core concepts", "zh-CN": "核心概念" },
          pages("sdk/overview", "sdk/identity"),
        ),
        nav.group({ en: "Publishing data", "zh-CN": "发布数据" }, pages("sdk/publication")),
      ]),
      section("core", "Core", [
        nav.group(
          { en: "Content and context", "zh-CN": "内容与上下文" },
          pages("sdk/content-model", "sdk/context", "sdk/persistence", "sdk/composition"),
        ),
        nav.group(
          { en: "Sources and resources", "zh-CN": "来源与资源" },
          pages("sdk/sources", "sdk/resource-generation", "sdk/extensions"),
        ),
        nav.group(
          { en: "Validate documents", "zh-CN": "验证文档" },
          pages("sdk/contracts", "sdk/sdk-validation"),
        ),
        nav.group({ en: "Reference", "zh-CN": "参考" }, [
          ...pages("reference/api", "reference/api/module-index", "reference/metadata-api"),
          nav.group({ en: "Public package entries", "zh-CN": "公开包入口" }, [
            nav.collection("reference/api"),
          ]),
          nav.group({ en: "Backup API example", "zh-CN": "备份 API 示例" }, [
            nav.collection("reference/backup-api"),
          ]),
        ]),
      ]),
      section("reader", "Reader", [
        nav.group({ en: "Read a publication", "zh-CN": "读取发布物" }, pages("sdk/reader")),
        nav.group({ en: "Storage adapters", "zh-CN": "存储适配器" }, pages("sdk/reader-storage")),
      ]),
      section("linker", "Linker", [
        nav.group(
          { en: "Resolve documentation dependencies", "zh-CN": "解析文档依赖" },
          pages("sdk/linker"),
        ),
        nav.group({ en: "Publish and upgrade", "zh-CN": "发布和升级" }, [
          nav.link(
            { en: "Publish an interface", "zh-CN": "发布接口" },
            "/sdk/linker/#publish-an-interface",
          ),
          nav.link(
            { en: "Compare an upgrade", "zh-CN": "比较升级前后的变化" },
            "/sdk/linker/#compare-an-upgrade",
          ),
        ]),
      ]),
      section("agents", { en: "Agents", "zh-CN": "Agent 指南" }, [
        nav.group(
          { en: "Get started", "zh-CN": "快速入门" },
          pages(
            "sdk/agent-quick-start",
            "agent/overview",
            "agent/skills",
            "agent/working-with-agents",
          ),
        ),
        nav.group(
          { en: "Agent workflows", "zh-CN": "Agent 工作流" },
          pages("agent/documentation", "agent/workflows", "agent/validation"),
        ),
      ]),
    ],
    {
      id: "sdk",
      role: "product",
      description: {
        en: "Compose, publish, and read portable documentation.",
        "zh-CN": "组合、发布和读取可移植文档。",
      },
    },
  ),
])

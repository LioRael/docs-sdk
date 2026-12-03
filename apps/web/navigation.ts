import { defineNavigation, nav, type NavigationDefinition } from "@docs-sdk-dev/core"

const pages = (...ids: string[]) => ids.map((id) => nav.document(id))
const section = (id: string, title: string, groups: readonly NavigationDefinition[]) =>
  nav.group(title, groups, { id, role: "section" })
const componentGroup = (title: string, scope: string, ...ids: string[]) =>
  nav.group(title, pages(...ids.map((id) => "framework/components/" + scope + "/" + id)))

export const products = defineNavigation([
  nav.group(
    "Docs Site",
    [
      section("overview", "Overview", [
        nav.group(
          "Get started",
          pages(
            "get-started/introduction",
            "get-started/quick-start",
            "get-started/installation",
            "get-started/choosing-an-approach",
          ),
        ),
        nav.group(
          "Project essentials",
          pages("get-started/project-structure", "get-started/concepts", "site/development"),
        ),
        nav.group("Agents", pages("site/agent-quick-start")),
      ]),
      section("authoring", "Authoring", [
        nav.group(
          "Write content",
          pages("site/authoring", "site/content-components", "reference/syntax"),
        ),
        nav.group(
          "Organize content",
          pages("site/navigation", "site/editions", "site/composition"),
        ),
      ]),
      section("configuration", "Configuration", [
        nav.group("Site experience", pages("site/appearance", "site/search")),
        nav.group("Delivery", pages("site/access", "site/metadata", "site/deploy")),
        nav.group("Reference", [
          ...pages("reference/configuration", "reference/cli", "reference/cli/operations"),
          nav.group("CLI commands", [nav.collection("reference/cli")]),
        ]),
      ]),
      section("guides", "Guides", [
        nav.group("Publish a site", pages("site/deployment-guides")),
        nav.group("Migrate and maintain", pages("reference/migration", "reference/diagnostics")),
        nav.group("Release support", pages("reference/compatibility")),
      ]),
    ],
    { id: "site", role: "product", description: "Author and publish a documentation site." },
  ),
  nav.group(
    "Docs Framework",
    [
      section("overview", "Overview", [
        nav.group("Choose a host", pages("framework/overview", "framework/hosts")),
        nav.group("Render a document", pages("framework/rendering", "framework/reading")),
        nav.group("Agents", pages("framework/agent-quick-start")),
      ]),
      section("components", "Components", [
        nav.group("Get started", [
          nav.document("framework/components/index"),
          nav.document("views/component-catalog", { title: "Component catalog" }),
        ]),
        componentGroup(
          "Content",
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
        componentGroup("Code", "code", "code-block", "code-group", "package-install", "copy"),
        componentGroup("Disclosure", "disclosure", "tabs", "accordion", "file-tree", "media-zoom"),
        componentGroup(
          "References",
          "references",
          "reference-link",
          "reference-preview",
          "api-reference",
          "api-request",
        ),
        componentGroup(
          "Navigation",
          "navigation",
          "navigation-tree",
          "outline",
          "dimension-picker",
          "document-navigation",
        ),
        componentGroup(
          "Reading",
          "reading",
          "reading-progress",
          "reading-mode",
          "reading-preferences",
          "feedback",
          "appearance",
        ),
        componentGroup(
          "Examples",
          "examples",
          "playground",
          "variant-playground",
          "resource-preview",
          "sandbox-preview",
        ),
        componentGroup(
          "Document experience",
          "document",
          "document",
          "document-content",
          "search",
          "agent-actions",
        ),
      ]),
      section("primitives", "Primitives", [
        nav.group(
          "Get started",
          pages("framework/primitives/index", "framework/content-primitives"),
        ),
        nav.group(
          "Structure a document",
          pages("framework/primitives/document", "framework/primitives/content"),
        ),
        nav.group(
          "Build an interactive reader",
          pages("framework/primitives/interactive", "framework/primitives/application"),
        ),
      ]),
      section("behaviors", "Behaviors", [
        nav.group("Get started", pages("framework/behaviors/index")),
        nav.group(
          "Find a document",
          pages("framework/behaviors/navigation", "framework/behaviors/search"),
        ),
        nav.group(
          "Read and interact",
          pages(
            "framework/behaviors/content",
            "framework/behaviors/reading",
            "framework/behaviors/resources",
          ),
        ),
      ]),
      section("guides", "Guides", [
        nav.group("Connect content", pages("framework/sources", "framework/generation")),
        nav.group("Build reference documentation", pages("framework/api-reference-example")),
        nav.group("Customize", pages("framework/custom-layout", "framework/extensions")),
      ]),
    ],
    {
      id: "framework",
      role: "product",
      description: "Build a document experience in your application.",
    },
  ),
  nav.group(
    "Docs SDK",
    [
      section("overview", "Overview", [
        nav.group("Core concepts", pages("sdk/overview", "sdk/identity")),
        nav.group("Publishing data", pages("sdk/publication")),
      ]),
      section("core", "Core", [
        nav.group(
          "Content and context",
          pages("sdk/content-model", "sdk/context", "sdk/persistence", "sdk/composition"),
        ),
        nav.group(
          "Sources and resources",
          pages("sdk/sources", "sdk/resource-generation", "sdk/extensions"),
        ),
        nav.group("Validate documents", pages("sdk/contracts", "sdk/sdk-validation")),
        nav.group("Reference", [
          ...pages("reference/api", "reference/api/module-index", "reference/metadata-api"),
          nav.group("Public package entries", [nav.collection("reference/api")]),
          nav.group("Backup API example", [nav.collection("reference/backup-api")]),
        ]),
      ]),
      section("reader", "Reader", [
        nav.group("Read a publication", pages("sdk/reader")),
        nav.group("Storage adapters", pages("sdk/reader-storage")),
      ]),
      section("linker", "Linker", [
        nav.group("Resolve documentation dependencies", pages("sdk/linker")),
        nav.group("Publish and upgrade", [
          nav.link("Publish an interface", "/sdk/linker/#publish-an-interface"),
          nav.link("Compare an upgrade", "/sdk/linker/#compare-an-upgrade"),
        ]),
      ]),
      section("agents", "Agents", [
        nav.group(
          "Get started",
          pages(
            "sdk/agent-quick-start",
            "agent/overview",
            "agent/skills",
            "agent/working-with-agents",
          ),
        ),
        nav.group(
          "Agent workflows",
          pages("agent/documentation", "agent/workflows", "agent/validation"),
        ),
      ]),
    ],
    {
      id: "sdk",
      role: "product",
      description: "Compose, publish, and read portable documentation.",
    },
  ),
])

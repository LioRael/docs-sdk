import type { Tutorial } from "@docs-sdk-dev/core/tutorial"

const preview = "content/pages/guide/preview.md"
const publish = "content/pages/guide/build.md"
const home = "content/pages/index.md"

export function siteTutorial(locale: "en" | "zh-CN"): Tutorial {
  const zh = locale === "zh-CN"
  const previewTitle = zh ? "预览文档" : "Preview the docs"
  const buildTitle = zh ? "构建站点" : "Build the site"
  const homeTitle = zh ? "站点手册" : "Site handbook"
  const instruction = zh ? "在项目根目录运行以下命令。" : "Run this command in the project root."
  const heading = zh ? "## 本地预览 [#local-preview]" : "## Local preview"
  const destination = zh
    ? "将 dist/site 目录部署到静态托管服务。"
    : "Deploy the dist/site directory to a static host."
  const startLink = zh
    ? "[预览](/guide/preview/#local-preview)"
    : "[Preview](/guide/preview/#local-preview)"
  const publishLink = zh ? "[构建](/guide/build/)" : "[Build](/guide/build/)"
  const dev = "```sh\ndocs dev\n```"
  const build = "```sh\ndocs build\n```"
  return {
    id: "site-handbook",
    revision: "1-" + locale,
    title: zh ? "编写一份站点手册" : "Write a site handbook",
    files: {
      [preview]: "# " + previewTitle + "\n\n" + instruction + "\n",
      [publish]: "# " + buildTitle + "\n\n" + instruction + "\n",
      [home]: "# " + homeTitle + "\n\n" + (zh ? "预览 · 构建" : "Preview · Build") + "\n",
    },
    steps: [
      {
        id: "preview",
        file: preview,
        title: zh ? "添加预览命令" : "Preview command",
        instruction: zh
          ? "在标题下方添加二级标题“## 本地预览 [#local-preview]”，然后在 sh 代码块里写入 docs dev。"
          : "Add the heading “## Local preview” below the title, then put docs dev in a fenced sh block.",
        solution: ["# " + previewTitle, heading, instruction, dev].join("\n\n") + "\n",
        checks: [
          {
            output: "html",
            contains: 'id="local-preview"',
            hint: zh
              ? "请保留标题末尾的 [#local-preview]。"
              : "Use a second-level heading named Local preview.",
          },
          {
            contains: dev,
            hint: zh
              ? "用三个反引号加 sh 开始代码块，另起一行写命令。"
              : "Start the fence with three backticks and sh. Write the command on its own line.",
          },
        ],
      },
      {
        id: "build",
        file: publish,
        title: zh ? "指明构建产物" : "Build output",
        instruction: zh
          ? "用 sh 代码块给出 docs build 命令，再告诉读者要部署的目录是 dist/site。"
          : "Show docs build in a fenced sh block. Tell the reader to deploy the dist/site directory.",
        solution: ["# " + buildTitle, instruction, build, destination].join("\n\n") + "\n",
        checks: [
          {
            contains: build,
            hint: zh
              ? "代码块中只需写 docs build。"
              : "Use docs build as the only line of the sh block.",
          },
          {
            contains: "dist/site",
            hint: zh ? "在代码块下方补充 dist/site 路径。" : "Mention dist/site below the command.",
          },
        ],
      },
      {
        id: "links",
        file: home,
        title: zh ? "连接两个页面" : "Page links",
        instruction: zh
          ? "把“预览”链接到 /guide/preview/#local-preview，把“构建”链接到 /guide/build/。"
          : "Link Preview to /guide/preview/#local-preview and Build to /guide/build/.",
        solution: "# " + homeTitle + "\n\n" + startLink + " · " + publishLink + "\n",
        checks: [
          { contains: startLink, hint: startLink },
          { contains: publishLink, hint: publishLink },
          { output: "html", contains: 'href="/guide/preview/#local-preview"' },
          { output: "html", contains: 'href="/guide/build/"' },
        ],
      },
    ],
  }
}

import { cliReference } from "@docs-sdk-dev/cli"
import summaries from "./cli-summaries.zh-CN.json" with { type: "json" }

export default cliReference({
  scope: "reference/cli",
  locale: "en",
  localizations: {
    "zh-CN": {
      title: "命令目录",
      description: "查找 CLI 命令、接受的参数及其用途。",
      command: "命令",
      purpose: "用途",
      summaries,
    },
  },
})

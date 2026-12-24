import { TutorialWorkspace } from "@docs-sdk-dev/solid/tutorial"
import "@docs-sdk-dev/web/tutorial.css"
import { siteTutorial } from "../_shared/tutorial"
import { projectArchive } from "../../pages/_parts/starter"

export default function SiteTutorial(props: { locale: "en" | "zh-CN" }) {
  const tutorial = siteTutorial(props.locale)
  return (
    <TutorialWorkspace
      tutorial={tutorial}
      locale={props.locale}
      storageKey="dev.docs-sdk"
      archive={async (files, guide) => {
        const zip = await projectArchive(
          tutorial.id,
          { ...files, "tutorial.md": guide },
          props.locale === "zh-CN"
            ? "编辑 `content/pages` 中的文件，然后运行 `npm run build`。`tutorial.md` 包含下载时的草稿。检查内容后，可运行 `npx docs verify-guide tutorial.md --allow-execute` 验证这份快照。"
            : "Edit `content/pages` and run `npm run build`. The file `tutorial.md` captures your drafts at download time. Inspect it first, then run `npx docs verify-guide tutorial.md --allow-execute` to verify the snapshot.",
        )
        return new Blob([new Uint8Array(zip)], { type: "application/zip" })
      }}
    />
  )
}

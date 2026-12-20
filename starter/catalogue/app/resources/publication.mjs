import { createDocs, publicPublication } from "@docs-sdk-dev/next/server";
import entries from "../../.docs-sdk/registry.json" with { type: "json" };

export const docs = createDocs({
  publicPublication: publicPublication(".docs-sdk/next-publication.json"),
});
export { entries };

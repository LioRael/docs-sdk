import { requestDocsPage } from "../../../../../../lib/request-docs-page"

const route = requestDocsPage(["guide", "reference-inputs", "regions", "europe", "alpine"])

export const generateMetadata = route.metadata
export default route.Page

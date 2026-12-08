import { requestDocsPage } from "../../../../../../lib/request-docs-page"

const route = requestDocsPage(["guide", "reference-inputs", "regions", "europe", "field-check"])

export const generateMetadata = route.metadata
export default route.Page

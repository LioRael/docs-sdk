import { publicationRedirects } from "@docs-sdk-dev/next/build"

const publication = "./.docs-sdk/web-publication.json"
export default {
  outputFileTracingIncludes: { "/**": [publication] },
  redirects: () => publicationRedirects(publication),
}

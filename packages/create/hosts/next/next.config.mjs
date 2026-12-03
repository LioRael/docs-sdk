import { publicationRedirects } from "@docs-sdk-dev/next/build"

const publication = "./.docs-sdk/web-publication.json"
export default {
  agentRules: false,
  outputFileTracingIncludes: { "/**": [publication] },
  redirects: () => publicationRedirects(publication),
}

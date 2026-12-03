import {
  publicationBasePath,
  publicationDiscoveryRewrites,
  publicationRedirects,
} from "@docs-sdk-dev/next/build"

const publication = "./.docs-sdk/web-publication.json"
export default {
  agentRules: false,
  basePath: await publicationBasePath(publication),
  htmlLimitedBots: /.*/,
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  outputFileTracingIncludes: { "/**": [publication] },
  redirects: () => publicationRedirects(publication),
  rewrites: publicationDiscoveryRewrites,
}

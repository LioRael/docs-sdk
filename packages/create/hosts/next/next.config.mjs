import { publicationDiscoveryRewrites, publicationRouting } from "@docs-sdk-dev/next/build"

const publication = "./.docs-sdk/web-publication.json"
export default {
  agentRules: false,
  ...(await publicationRouting(publication)),
  htmlLimitedBots: /.*/,
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  outputFileTracingIncludes: { "/**": [publication] },
  rewrites: publicationDiscoveryRewrites,
}

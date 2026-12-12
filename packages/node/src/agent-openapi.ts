export const agentOpenApi = {
  openapi: "3.1.0",
  info: {
    title: "Documentation API",
    version: "1.0.0",
    description:
      "Read-only access to the public documentation publication. No API key is required. Version v1 permits backward-compatible additions. The response Link header identifies the deprecation policy.",
  },
  paths: {
    "/api/v1/docs": {
      get: {
        operationId: "listDocs",
        summary: "List published documentation",
        description:
          "List the titles, routes, editions and Markdown artifact paths in the active documentation build. Supply a locale to return only that language edition.",
        responses: {
          "200": {
            description: "Current documentation catalog.",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/Catalog",
                },
              },
            },
          },
          "500": {
            description: "The publication could not be read.",
            content: {
              "application/problem+json": {
                schema: {
                  $ref: "#/components/schemas/Problem",
                },
              },
            },
          },
          "400": {
            description: "The locale parameter was repeated or does not name a published language.",
            content: {
              "application/problem+json": {
                schema: {
                  $ref: "#/components/schemas/Problem",
                },
              },
            },
          },
        },
        parameters: [
          {
            name: "locale",
            in: "query",
            required: false,
            description:
              "Return only the selected published language edition. Omit this parameter to list all editions.",
            schema: {
              type: "string",
            },
          },
        ],
      },
    },
    "/api/v1/docs/page": {
      get: {
        operationId: "getDocPage",
        summary: "Read a published page",
        description:
          "Read the Markdown and metadata for a published page identified by a catalog route. Select the translated route to read its edition.",
        parameters: [
          {
            name: "path",
            in: "query",
            required: true,
            description: "Root-relative documentation route from the catalog.",
            schema: {
              type: "string",
              pattern: "^/",
            },
          },
        ],
        responses: {
          "200": {
            description: "Markdown and metadata for the requested page.",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/Page",
                },
              },
            },
          },
          "400": {
            description: "The path parameter is missing or invalid.",
            content: {
              "application/problem+json": {
                schema: {
                  $ref: "#/components/schemas/Problem",
                },
              },
            },
          },
          "404": {
            description: "The requested document is absent from the active build.",
            content: {
              "application/problem+json": {
                schema: {
                  $ref: "#/components/schemas/Problem",
                },
              },
            },
          },
          "500": {
            description: "The publication could not be read.",
            content: {
              "application/problem+json": {
                schema: {
                  $ref: "#/components/schemas/Problem",
                },
              },
            },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      Document: {
        type: "object",
        properties: {
          route: {
            type: "string",
            description: "Root-relative canonical HTML route.",
          },
          title: {
            type: "string",
            description: "Title of the published document.",
          },
          description: {
            type: "string",
            description: "Summary of the document when available.",
          },
          dimensions: {
            type: "object",
            description: "Edition selectors such as locale.",
            additionalProperties: {
              type: "string",
            },
          },
          markdownPath: {
            type: "string",
            description:
              "Root-relative URL path to the raw Markdown artifact, including the site base path.",
            pattern: "^/",
          },
        },
        required: ["route", "title", "dimensions", "markdownPath"],
      },
      Catalog: {
        type: "object",
        properties: {
          buildRevision: {
            type: "string",
            description: "SHA-256 revision of the published documentation build.",
            pattern: "^[0-9a-f]{64}$",
          },
          documents: {
            type: "array",
            description: "Documents available in this build.",
            items: {
              $ref: "#/components/schemas/Document",
            },
          },
        },
        required: ["buildRevision", "documents"],
      },
      Page: {
        type: "object",
        properties: {
          buildRevision: {
            type: "string",
            description: "SHA-256 revision of the published documentation build.",
            pattern: "^[0-9a-f]{64}$",
          },
          document: {
            $ref: "#/components/schemas/Document",
          },
          markdown: {
            type: "string",
            description: "Published Markdown for the requested edition.",
          },
        },
        required: ["buildRevision", "document", "markdown"],
      },
      Problem: {
        type: "object",
        properties: {
          type: {
            type: "string",
            description: "RFC 9457 problem type.",
          },
          title: {
            type: "string",
            description: "Short error summary.",
          },
          status: {
            type: "integer",
            description: "HTTP status code.",
          },
          code: {
            type: "string",
            description: "Stable documentation API error code.",
          },
          detail: {
            type: "string",
            description: "What prevented the request from succeeding.",
          },
          resolution: {
            type: "string",
            description: "How to recover from the error.",
          },
        },
        required: ["type", "title", "status", "code", "detail", "resolution"],
      },
    },
  },
}

/** Only add the quota contract when the publication has configured the Vercel adapter. */
export function quotaPaths(paths: typeof agentOpenApi.paths) {
  const quotaHeaders = {
    "RateLimit-Policy": {
      description: "Configured policy and window, as an HTTP Structured Field.",
      schema: { type: "string" },
    },
    RateLimit: {
      description: "Available quota and time remaining in the active policy window.",
      schema: { type: "string" },
    },
  }
  return Object.fromEntries(
    Object.entries(paths).map(([path, { get }]) => [
      path,
      {
        get: {
          ...get,
          responses: {
            ...get.responses,
            "200": { ...get.responses["200"], headers: quotaHeaders },
            "429": {
              description: "The Vercel instance request quota for the client was reached.",
              headers: {
                ...quotaHeaders,
                "Retry-After": {
                  description: "Seconds until the current quota window ends.",
                  schema: { type: "integer", minimum: 1 },
                },
              },
              content: {
                "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } },
              },
            },
          },
        },
      },
    ]),
  )
}

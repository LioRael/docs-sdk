import type { PublishedContext } from "@docs-sdk-dev/core/context"
import { documentKey, type Manifest } from "@docs-sdk-dev/reader"

export const preferenceContract: PublishedContext = {
  dimensionBindings: { accent: "project:accent", locale: "project:locale" },
  keys: [
    {
      id: "accent",
      values: ["blue", "red", "green"],
      default: "blue",
      persistence: { adapter: "local", sync: true },
    },
    {
      id: "density",
      values: ["normal", "compact"],
      default: "normal",
      persistence: { adapter: "cookie", sync: true },
      url: false,
    },
    {
      id: "view",
      values: ["simple", "expanded"],
      default: "simple",
      persistence: "session",
      url: false,
    },
    {
      id: "locale",
      values: ["en", "fr"],
      default: "en",
      persistence: { adapter: "local", sync: true },
      url: false,
    },
    {
      id: "audience",
      values: ["public", "staff"],
      default: "public",
      persistence: "cookie",
    },
  ],
  locked: ["audience"],
  grants: { Preferences: { read: ["accent", "density"], write: ["accent", "density"] } },
}

export const preferenceManifest: Manifest = {
  schemaVersion: 1,
  buildRevision: "persistence-fixture",
  dimensionDeclarations: [
    {
      owner: { kind: "project" },
      source: "custom host fixture",
      definitions: {
        accent: {
          kind: "preference",
          values: ["blue", "red", "green"],
          default: "blue",
          contextKey: "accent",
          persistence: { adapter: "local", sync: true },
        },
        locale: {
          kind: "edition",
          values: ["en", "fr"],
          default: "en",
          persistence: { adapter: "local", sync: true },
        },
      },
    },
  ],
  documents: ["en", "fr"].map((locale) => {
    const identity = { scope: "guide", id: "intro", dimensions: { locale } }
    return {
      key: documentKey(identity),
      identity,
      route: "/" + locale,
      title: "Introduction",
      mode: "markdown",
      provenance: [],
      markdown: "",
      sections: [],
    }
  }),
}
